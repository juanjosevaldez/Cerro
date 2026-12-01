// Supabase sign-in check for every console function (decision D7).
// - The browser sends the Supabase access token as `Authorization: Bearer <jwt>`.
// - Asymmetric tokens (ES256/RS256/EdDSA) are verified locally against the project's JWKS
//   (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`), with issuer `<SUPABASE_URL>/auth/v1`, audience
//   `authenticated` and expiry checked.
// - Legacy HS256 tokens can't be verified without the JWT secret, which we don't hold; for those we ask
//   Supabase Auth itself (`GET /auth/v1/user`), which validates the token and returns the user.
// - Access requires app_metadata.role === "super_admin". user_metadata is ignored: users can edit it.
// No service-role key is used anywhere.
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from "jose";
import { config, ConfigError } from "./env.ts";
import { errors } from "./http.ts";

export type Admin = { userId: string; email: string | null };
type Claims = JWTPayload & { email?: string; app_metadata?: { role?: unknown }; user_metadata?: unknown };

let jwks: { url: string; set: ReturnType<typeof createRemoteJWKSet> } | null = null;
function getJwks(base: string) {
  const url = `${base}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwks.url !== url) jwks = { url, set: createRemoteJWKSet(new URL(url), { cooldownDuration: 30_000, cacheMaxAge: 600_000 }) };
  return jwks.set;
}

export function isSuperAdmin(claims: { app_metadata?: { role?: unknown } } | null | undefined): boolean {
  return claims?.app_metadata?.role === "super_admin";
}

function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(h);
  return m ? m[1] : null;
}

async function verifyViaAuthServer(base: string, token: string): Promise<Claims | null> {
  const res = await fetch(`${base}/auth/v1/user`, { headers: { authorization: `Bearer ${token}`, apikey: config.supabaseAnonKey() } });
  if (!res.ok) return null;
  const user = (await res.json()) as { id?: string; email?: string; app_metadata?: { role?: unknown } };
  if (!user?.id) return null;
  return { sub: user.id, email: user.email, app_metadata: user.app_metadata };
}

export async function verifyToken(token: string): Promise<Claims | null> {
  const base = config.supabaseUrl();
  let alg: string | undefined;
  try { alg = decodeProtectedHeader(token).alg; } catch { return null; }
  if (alg === "HS256") return verifyViaAuthServer(base, token);
  if (!alg || !["ES256", "RS256", "EdDSA"].includes(alg)) return null;
  try {
    const { payload } = await jwtVerify(token, getJwks(base), {
      issuer: `${base}/auth/v1`, audience: "authenticated", algorithms: ["ES256", "RS256", "EdDSA"], clockTolerance: 30,
    });
    return payload as Claims;
  } catch {
    return null;
  }
}

/** Returns the admin, or a ready-made 401/403/503 Response. */
export async function requireAdmin(req: Request): Promise<Admin | Response> {
  const token = bearer(req);
  if (!token) return errors.unauthorized();
  let claims: Claims | null;
  try {
    claims = await verifyToken(token);
  } catch (e) {
    if (e instanceof ConfigError) { console.error("auth config:", e.message); return errors.unavailable("sign-in is not configured"); }
    console.error("auth error"); return errors.unauthorized();
  }
  if (!claims?.sub) return errors.unauthorized();
  if (!isSuperAdmin(claims)) return errors.forbidden("not_admin");
  return { userId: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}
