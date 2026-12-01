// Supabase sign-in check for every console function (decision D7). Reviewed by Vera (security-engineer).
// Sources (Supabase docs, read 2026-12-01): https://supabase.com/docs/guides/auth/jwts and
// https://supabase.com/docs/guides/auth/signing-keys
// - The browser sends the Supabase access token as `Authorization: Bearer <jwt>`.
// - Asymmetric tokens (ES256 / RS256, the algorithms Supabase documents) are verified locally against the
//   project's JWKS (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`) with issuer `<SUPABASE_URL>/auth/v1`,
//   audience `authenticated`, and required `exp`, `iat`, `sub`. The key set is cached in the warm function
//   for 10 min, and a refetch is allowed at most every 30 s (for an unknown `kid`, e.g. after key rotation).
// - HS256 (shared-secret) tokens can't be verified without the JWT secret, which we don't hold. As Supabase
//   recommends, we ask the Auth server (`GET /auth/v1/user` with the publishable key). Only after it answers
//   200 for the same `sub` do we read the token's other claims (iss, aud, iat, amr).
// - Access requires app_metadata.role === "super_admin". user_metadata is never read: users can edit it.
//   Anonymous users (is_anonymous) and non-`authenticated` roles are refused.
// - Step-up for Approve: `requireAdmin(req, { maxAuthAgeSec })` refuses tokens whose most recent
//   interactive sign-in (`amr[].timestamp` of password/oauth/otp/totp/magiclink/sso/saml, never
//   token_refresh) is older than the limit, with 401 { error: "reauth_required" }. So a stolen refresh
//   token alone can't approve.
// No service-role key is used anywhere.
import { createRemoteJWKSet, decodeJwt, decodeProtectedHeader, jwtVerify, type JWTPayload } from "jose";
import { config, ConfigError } from "./env.ts";
import { errors, json } from "./http.ts";

export type Admin = { userId: string; email: string | null; authTime: number | null };
type Amr = { method?: unknown; timestamp?: unknown };
export type Claims = JWTPayload & {
  email?: unknown; role?: unknown; is_anonymous?: unknown; amr?: unknown;
  app_metadata?: { role?: unknown }; user_metadata?: unknown;
};

/** Algorithms Supabase documents for access tokens. HS256 is handled separately (Auth server check). */
export const ASYMMETRIC_ALGS = ["ES256", "RS256"] as const;
/** Approve deploys to production (D3): require a sign-in in the last 15 minutes. */
export const APPROVE_MAX_AUTH_AGE_SEC = 15 * 60;
const AUTH_SERVER_TIMEOUT_MS = 5_000;

let jwks: { url: string; set: ReturnType<typeof createRemoteJWKSet> } | null = null;
function getJwks(base: string) {
  const url = `${base}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwks.url !== url) {
    jwks = { url, set: createRemoteJWKSet(new URL(url), { cooldownDuration: 30_000, cacheMaxAge: 600_000, timeoutDuration: AUTH_SERVER_TIMEOUT_MS }) };
  }
  return jwks.set;
}

export function isSuperAdmin(claims: { app_metadata?: { role?: unknown } } | null | undefined): boolean {
  return claims?.app_metadata?.role === "super_admin";
}

/**
 * `amr` methods that prove the user just signed in interactively. Excluded on purpose: token_refresh (a
 * refresh must never reset the step-up clock), anonymous, invite, email/signup, email_change, recovery.
 * Source: https://supabase.com/docs/guides/auth/jwt-fields (amr timestamps are Unix seconds).
 */
export const INTERACTIVE_AMR_METHODS: ReadonlySet<string> = new Set(["password", "oauth", "otp", "totp", "magiclink", "sso/saml"]);

/** Most recent interactive sign-in time (Unix seconds) from `amr`, or null (fail closed). */
export function authTime(claims: { amr?: unknown } | null | undefined): number | null {
  if (!Array.isArray(claims?.amr)) return null;
  let best: number | null = null;
  for (const a of claims.amr as Amr[]) {
    if (typeof a?.method !== "string" || !INTERACTIVE_AMR_METHODS.has(a.method)) continue;
    const t = a.timestamp;
    if (typeof t !== "number" || !Number.isFinite(t) || t <= 0) continue;
    if (best === null || t > best) best = t;
  }
  return best;
}

/** True when the user signed in within `maxAgeSec` (30 s clock tolerance; future times beyond that are refused). */
export function isRecentAuth(claims: { amr?: unknown } | null | undefined, maxAgeSec: number, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const t = authTime(claims);
  if (t === null) return false;
  if (t > nowSec + 30) return false;
  return nowSec - t <= maxAgeSec;
}

function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  if (h.length > 8192) return null;
  const m = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(h);
  return m ? m[1] : null;
}

/** Claims every accepted token must satisfy, whatever the verification path. */
function claimsAcceptable(c: Claims, base: string): boolean {
  if (typeof c.sub !== "string" || !c.sub) return false;
  if (c.iss !== `${base}/auth/v1`) return false;
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes("authenticated")) return false;
  if (c.role !== "authenticated") return false;       // not "anon" or "service_role"
  if (c.is_anonymous === true) return false;
  return true;
}

async function verifyViaAuthServer(base: string, token: string): Promise<Claims | null> {
  let unverified: Claims;
  try { unverified = decodeJwt(token) as Claims; } catch { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (typeof unverified.exp !== "number" || unverified.exp < now - 30) return null;   // don't spend a call on junk
  const res = await fetch(`${base}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}`, apikey: config.supabaseAnonKey() },
    signal: AbortSignal.timeout(AUTH_SERVER_TIMEOUT_MS),
    redirect: "error",
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: unknown; email?: unknown; app_metadata?: { role?: unknown }; is_anonymous?: unknown };
  // The Auth server validated the signature and expiry; the token's claims are now trustworthy. The role
  // comes from the server's fresh user record, so a demotion applies immediately on this path.
  if (typeof user?.id !== "string" || user.id !== unverified.sub) return null;
  return { ...unverified, email: user.email, app_metadata: user.app_metadata, is_anonymous: user.is_anonymous === true || unverified.is_anonymous === true };
}

export async function verifyToken(token: string): Promise<Claims | null> {
  const base = config.supabaseUrl();
  let alg: string | undefined;
  try { alg = decodeProtectedHeader(token).alg; } catch { return null; }
  let claims: Claims | null;
  if (alg === "HS256") {
    claims = await verifyViaAuthServer(base, token);
  } else if (alg && (ASYMMETRIC_ALGS as readonly string[]).includes(alg)) {
    try {
      const { payload } = await jwtVerify(token, getJwks(base), {
        issuer: `${base}/auth/v1`, audience: "authenticated", algorithms: [...ASYMMETRIC_ALGS],
        requiredClaims: ["exp", "iat", "sub"], clockTolerance: 30,
      });
      claims = payload as Claims;
    } catch {
      return null;
    }
  } else {
    return null;                                        // "none", HS384, EdDSA, anything undocumented
  }
  return claims && claimsAcceptable(claims, base) ? claims : null;
}

export type RequireOptions = {
  /** Step-up: refuse with 401 reauth_required unless the user signed in within this many seconds. */
  maxAuthAgeSec?: number;
};

/** 401 the console UI acts on by asking the user to sign in again (then retrying Approve). */
export function reauthRequired(maxAgeSec: number): Response {
  return json(401, { error: "reauth_required", maxAgeSec },
    { "www-authenticate": `Bearer error="insufficient_user_authentication", error_description="sign in again", max_age=${maxAgeSec}` });
}

/** Returns the admin, or a ready-made 401/403/503 Response. */
export async function requireAdmin(req: Request, opts: RequireOptions = {}): Promise<Admin | Response> {
  const token = bearer(req);
  if (!token) return errors.unauthorized();
  let claims: Claims | null;
  try {
    claims = await verifyToken(token);
  } catch (e) {
    if (e instanceof ConfigError) { console.error("auth config:", e.message); return errors.unavailable("sign-in is not configured"); }
    console.error("auth error:", e instanceof Error ? e.name : "unknown");   // never log the token
    return errors.unauthorized();
  }
  if (!claims?.sub) return errors.unauthorized();
  if (!isSuperAdmin(claims)) return errors.forbidden("not_admin");
  if (opts.maxAuthAgeSec !== undefined && !isRecentAuth(claims, opts.maxAuthAgeSec)) return reauthRequired(opts.maxAuthAgeSec);
  return { userId: claims.sub, email: typeof claims.email === "string" ? claims.email : null, authTime: authTime(claims) };
}

/** Approve (D3: commits straight to main) needs a recent sign-in. */
export const requireRecentAdmin = (req: Request) => requireAdmin(req, { maxAuthAgeSec: APPROVE_MAX_AUTH_AGE_SEC });
