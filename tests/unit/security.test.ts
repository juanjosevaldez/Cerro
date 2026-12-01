// Allow-list, path traversal, test-mode guard and the agent manifest (Vera's checks, Petra's tests).
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
type KeyLike = CryptoKey;
import { checkReadPath, checkWritePath } from "../../netlify/lib/allowlist.ts";
import { config, isTestMode, runningOnNetlify } from "../../netlify/lib/env.ts";
import { validateProposalInput } from "../../netlify/lib/proposals.ts";
import { APPROVE_MAX_AUTH_AGE_SEC, authTime, isRecentAuth, isSuperAdmin, requireAdmin, requireRecentAdmin, verifyToken } from "../../netlify/lib/auth.ts";
import { originAllowed, readJson, SECURITY_HEADERS } from "../../netlify/lib/http.ts";

describe("write allow-list", () => {
  it("allows app code (outside scoring), public assets and docs", () => {
    for (const p of ["src/ui/day-view.ts", "src/copy.ts", "public/icons/icon-192.png", "docs/design/today.md"]) expect(checkWritePath(p)).toEqual({ ok: true });
  });
  it.each(["src/scoring/score.ts", "src/scoring/types.ts", "src/Scoring/score.ts", "tests/unit/x.test.ts", "tests/unit/security.test.ts",
    "tests/functions/console.test.ts", "tests/e2e/console.spec.ts", "src/ui/day-view.test.ts", "src/ui/x.spec.tsx", "src/ui/__tests__/a.ts"])(
    "scoring and tests need a pull request, not console Approve: %s is denied", (p) => expect(checkWritePath(p)).toEqual({ ok: false, why: "denied" }));
  it.each([
    ["netlify/functions/agents-chat.mts", "denied"], ["netlify/lib/auth.ts", "denied"], ["netlify.toml", "denied"], ["package.json", "denied"],
    ["package-lock.json", "denied"], [".github/workflows/ci.yml", "denied"], [".claude/agents/orchestrator.md", "denied"],
    ["scripts/build-agents.mjs", "not on allow-list"], ["src/.env.production", "denied"], ["src/../netlify/functions/x.ts", "absolute or traversal"],
    ["../../etc/passwd", "absolute or traversal"], ["/src/a.ts", "absolute or traversal"], ["src//a.ts", "not normalised"], ["src/./a.ts", "not normalised"],
    ["src%2f..%2fnetlify/x.ts", "forbidden characters or encoding"], ["src\\..\\netlify\\x.ts", "forbidden characters or encoding"],
    ["public/sw.js", "not on allow-list"], ["docs/security-threat-model.md", "not on allow-list"], ["README.md", "not on allow-list"],
  ])("blocks %s (%s)", (p, why) => {
    const r = checkWritePath(p);
    expect(r.ok).toBe(false);
    if (!r.ok && why !== "not on allow-list") expect(r.why).toBe(why);
  });
  it("scripts/ is denied (deny wins)", () => expect(checkWritePath("scripts/x.ts")).toEqual({ ok: false, why: "denied" }));
  it("read list excludes secrets and generated prompts", () => {
    expect(checkReadPath(".env").ok).toBe(false);
    expect(checkReadPath("netlify/lib/_generated/agents-prompts.json").ok).toBe(false);
    expect(checkReadPath("netlify/lib/auth.ts").ok).toBe(true);
  });
});

describe("proposal validation", () => {
  it("rejects bad paths, too many files and oversized content", () => {
    expect(validateProposalInput({ title: "t", summary: "", files: [{ path: "netlify.toml", action: "update", content: "x" }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "t", summary: "", files: Array.from({ length: 11 }, (_, i) => ({ path: `docs/${i}.md`, action: "create", content: "x" })) }).ok).toBe(false);
    expect(validateProposalInput({ title: "t", summary: "", files: [{ path: "docs/a.md", action: "create", content: "x".repeat(100_001) }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "", summary: "", files: [{ path: "docs/a.md", action: "create", content: "x" }] }).ok).toBe(false);
    expect(validateProposalInput({ title: "ok", summary: "s", files: [{ path: "docs/a.md", action: "create", content: "x" }] }).ok).toBe(true);
  });
});

describe("super_admin comes only from app_metadata", () => {
  it("ignores user_metadata", () => {
    expect(isSuperAdmin({ app_metadata: { role: "super_admin" } })).toBe(true);
    expect(isSuperAdmin({ app_metadata: {}, ...({ user_metadata: { role: "super_admin" } }) })).toBe(false);
    expect(isSuperAdmin({ app_metadata: { role: "admin" } })).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
  });
});

describe("test-mode guard", () => {
  it("is off unless BEACHDAY_TEST_MODE=1", () => expect(isTestMode({})).toBe(false));
  it("is on locally", () => expect(isTestMode({ BEACHDAY_TEST_MODE: "1" })).toBe(true));
  it.each([{ CONTEXT: "production" }, { NETLIFY: "true" }, { SITE_ID: "abc" }, { AWS_LAMBDA_FUNCTION_NAME: "f" }, { CONTEXT: "deploy-preview" }, { NETLIFY_DEV: "true" }])(
    "is refused on Netlify: %o", (extra) => {
      expect(runningOnNetlify(extra)).toBe(true);
      expect(isTestMode({ BEACHDAY_TEST_MODE: "1", ...extra })).toBe(false);
    });
});

describe("path checks: hostile inputs (Vera, wave 1)", () => {
  it.each([
    ["src/a b.ts", "forbidden characters or encoding"], ["src/a\nb.ts", "forbidden characters or encoding"],
    ["src/\u2024\u2024/netlify/x.ts", "forbidden characters or encoding"], ["src/caf\u00e9.ts", "forbidden characters or encoding"],
    ["src/a\u0000.ts", "forbidden characters or encoding"], ["src/%2e%2e/x.ts", "forbidden characters or encoding"],
    ["src/%252e%252e/x.ts", "forbidden characters or encoding"], ["src/a\"b.ts", "forbidden characters or encoding"],
    ["public/_headers", "denied"], ["public/_redirects", "denied"], ["src/_headers.json", "denied"], ["src/sw.ts", "denied"],
    ["NETLIFY.toml", "denied"], ["Netlify/functions/x.ts", "denied"], ["src/.ENV.local", "denied"], ["src/.hidden/x.ts", "denied"],
    ["tests/../.github/workflows/x.yml", "absolute or traversal"], ["src/a/", "not on allow-list"],
  ])("write blocks %j (%s)", (p, why) => expect(checkWritePath(p)).toEqual({ ok: false, why }));
  it("deny beats allow inside allowed trees", () => {
    for (const p of ["src/.env", "src/config/.env.production", "tests/.secret.json", "public/_headers.txt", "public/sw.js"]) expect(checkWritePath(p).ok).toBe(false);
  });
  it("rejects non-strings and over-long paths", () => {
    for (const p of [undefined, null, 42, {}, ["src/a.ts"], "", "src/" + "a".repeat(200) + ".ts"]) expect(checkWritePath(p).ok).toBe(false);
  });
  it("read denies secrets case-insensitively and VCS/build internals", () => {
    for (const p of [".ENV", "src/.Env.local", ".git/config", ".git", "node_modules/x/index.js", "dist", "dist/index.html", "certs/server.PEM", ".npmrc", "../x", "/etc/passwd", "a%2fb"]) expect(checkReadPath(p).ok, p).toBe(false);
    for (const p of ["", "src/main.ts", "docs/decisions.md", "netlify/lib/auth.ts"]) expect(checkReadPath(p).ok, p).toBe(true);
  });
});

describe("SUPABASE_URL must be an https origin", () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });
  it.each(["http://abc.supabase.co", "https://abc.supabase.co/auth/v1", "https://u:p@abc.supabase.co", "https://abc.supabase.co?x=1", "not a url", ""])("refuses %j", (v) => {
    process.env = { ...saved, SUPABASE_URL: v, BEACHDAY_TEST_MODE: "" };
    expect(() => config.supabaseUrl()).toThrow();
  });
  it("accepts an origin (trailing slash trimmed)", () => {
    process.env = { ...saved, SUPABASE_URL: "https://abc.supabase.co/", BEACHDAY_TEST_MODE: "" };
    expect(config.supabaseUrl()).toBe("https://abc.supabase.co");
  });
  it("http is refused even with test mode when on Netlify", () => {
    process.env = { ...saved, SUPABASE_URL: "http://127.0.0.1:1", BEACHDAY_TEST_MODE: "1", LAMBDA_TASK_ROOT: "/var/task" };
    expect(() => config.supabaseUrl()).toThrow(/https/);
  });
  it.each([{ LAMBDA_TASK_ROOT: "/var/task" }, { AWS_EXECUTION_ENV: "AWS_Lambda_nodejs22.x" }, { NETLIFY_BUILD_BASE: "/opt/build" }, { CONTEXT: "dev" }, { NETLIFY_BLOBS_CONTEXT: "x" }, { DEPLOY_ID: "d" }])(
    "test mode refused on %o", (extra) => expect(isTestMode({ BEACHDAY_TEST_MODE: "1", ...extra })).toBe(false));
  it("only the exact value 1 enables test mode", () => {
    for (const v of ["true", "yes", " 1", "01"]) expect(isTestMode({ BEACHDAY_TEST_MODE: v })).toBe(false);
  });
});

describe("function headers and request guards", () => {
  it("security headers are set for every function response", () => {
    expect(SECURITY_HEADERS).toMatchObject({ "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-resource-policy": "same-origin" });
    expect(SECURITY_HEADERS["content-security-policy"]).toContain("default-src 'none'");
    expect(SECURITY_HEADERS["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(Object.keys(SECURITY_HEADERS).some((h) => h.startsWith("access-control-"))).toBe(false);   // no CORS
  });
  const post = (h: Record<string, string>) => new Request("https://beach.test/api/proposals/p1/approve", { method: "POST", headers: h });
  it("origin check: same origin passes; cross-site, null, missing and Fetch-Metadata mismatches fail", () => {
    expect(originAllowed(post({ origin: "https://beach.test", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(originAllowed(post({ origin: "https://beach.test" }))).toBe(true);
    expect(originAllowed(post({ origin: "https://evil.example" }))).toBe(false);
    expect(originAllowed(post({ origin: "null" }))).toBe(false);
    expect(originAllowed(post({}))).toBe(false);
    expect(originAllowed(post({ origin: "https://beach.test", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(originAllowed(post({ origin: "https://beach.test", "sec-fetch-site": "same-site" }))).toBe(false);
    expect(originAllowed(post({ origin: "https://beach.test.evil.example" }))).toBe(false);
  });
  it("readJson counts UTF-8 bytes, not characters, and rejects invalid UTF-8", async () => {
    const big = JSON.stringify({ s: "\u00e9".repeat(60) });                // 60 chars, 120 bytes
    await expect(readJson(new Request("https://x/", { method: "POST", body: big }), 100)).rejects.toThrow(RangeError);
    await expect(readJson(new Request("https://x/", { method: "POST", body: new Uint8Array([0x22, 0xff, 0x22]) }), 100)).rejects.toThrow();
    await expect(readJson(new Request("https://x/", { method: "POST", body: '{"a":1}' }), 100)).resolves.toEqual({ a: 1 });
  });
});

describe("recent sign-in for Approve (amr)", () => {
  const now = 1_800_000_000;
  it("uses the latest interactive sign-in (Unix seconds)", () => {
    expect(authTime({ amr: [{ method: "password", timestamp: now - 5000 }, { method: "oauth", timestamp: now - 60 }] })).toBe(now - 60);
    for (const m of ["password", "oauth", "otp", "totp", "magiclink", "sso/saml"]) expect(authTime({ amr: [{ method: m, timestamp: now }] }), m).toBe(now);
    for (const amr of [undefined, null, "x", [], [{ method: "password" }], [{ method: "password", timestamp: "1" }], [{ method: "password", timestamp: -1 }], [{ timestamp: now }]]) expect(authTime({ amr })).toBeNull();
  });
  it("ignores token_refresh and non-sign-in methods, failing closed when nothing is left", () => {
    for (const m of ["token_refresh", "anonymous", "invite", "email/signup", "email_change", "recovery", "PASSWORD"]) expect(authTime({ amr: [{ method: m, timestamp: now }] }), m).toBeNull();
    // A fresh refresh must not reset the clock set by an old password sign-in.
    const refreshed = { amr: [{ method: "password", timestamp: now - 3600 }, { method: "token_refresh", timestamp: now - 5 }] };
    expect(authTime(refreshed)).toBe(now - 3600);
    expect(isRecentAuth(refreshed, 900, now)).toBe(false);
  });
  it("a millisecond timestamp reads as far future and is refused", () => {
    expect(isRecentAuth({ amr: [{ method: "password", timestamp: now * 1000 }] }, 900, now)).toBe(false);
  });
  it("is recent only within the window and not from the future", () => {
    expect(APPROVE_MAX_AUTH_AGE_SEC).toBe(900);
    expect(isRecentAuth({ amr: [{ method: "password", timestamp: now - 899 }] }, 900, now)).toBe(true);
    expect(isRecentAuth({ amr: [{ method: "password", timestamp: now - 901 }] }, 900, now)).toBe(false);
    expect(isRecentAuth({ amr: [{ method: "password", timestamp: now + 3600 }] }, 900, now)).toBe(false);
    expect(isRecentAuth({}, 900, now)).toBe(false);
  });
});

describe("requireAdmin against a local JWKS and Auth server (real verification code)", () => {
  let server: Server; let base = ""; let key: KeyLike; let rsKey: KeyLike;
  const authUserCalls: string[] = [];
  let authUserReply: { status: number; body: unknown } = { status: 401, body: {} };
  const saved = { ...process.env };
  beforeAll(async () => {
    const kp = await generateKeyPair("ES256", { extractable: true }); key = kp.privateKey;
    const rs = await generateKeyPair("RS256", { extractable: true }); rsKey = rs.privateKey;
    const keys = [{ ...(await exportJWK(kp.publicKey)), kid: "es", alg: "ES256", use: "sig" }, { ...(await exportJWK(rs.publicKey)), kid: "rs", alg: "RS256", use: "sig" }];
    server = createServer((req, res) => {
      if (req.url === "/auth/v1/.well-known/jwks.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ keys })); }
      if (req.url === "/auth/v1/user") {
        authUserCalls.push(String(req.headers.apikey));
        res.writeHead(authUserReply.status, { "content-type": "application/json" }); return res.end(JSON.stringify(authUserReply.body));
      }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const a = server.address(); base = `http://127.0.0.1:${typeof a === "object" && a ? a.port : 0}`;
    Object.assign(process.env, { BEACHDAY_TEST_MODE: "1", SUPABASE_URL: base, SUPABASE_ANON_KEY: "pk-test" });
  });
  afterAll(async () => { process.env = { ...saved }; await new Promise<void>((r) => server.close(() => r())); });

  const nowS = () => Math.floor(Date.now() / 1000);
  const base_claims = (over: Record<string, unknown> = {}) => ({
    email: "a@example.test", role: "authenticated", is_anonymous: false,
    app_metadata: { provider: "email", providers: ["email"], role: "super_admin" }, user_metadata: {},
    amr: [{ method: "password", timestamp: nowS() - 60 }], ...over,
  });
  async function es(over: Record<string, unknown> = {}, opt: { iss?: string; aud?: string; exp?: number; sub?: string | null; iat?: boolean; kid?: string; alg?: string; k?: KeyLike } = {}) {
    let j = new SignJWT(base_claims(over)).setProtectedHeader({ alg: opt.alg ?? "ES256", kid: opt.kid ?? "es" })
      .setIssuer(opt.iss ?? `${base}/auth/v1`).setAudience(opt.aud ?? "authenticated").setExpirationTime(opt.exp ?? nowS() + 3600);
    if (opt.sub !== null) j = j.setSubject(opt.sub ?? "user-1");
    if (opt.iat !== false) j = j.setIssuedAt();
    return j.sign(opt.k ?? key);
  }
  const req = (token?: string, path = "/api/agents") => new Request(`https://beach.test${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const status = async (p: Promise<unknown>) => { const r = await p; return r instanceof Response ? r.status : 200; };

  it("accepts a valid ES256 and RS256 super_admin token", async () => {
    expect(await requireAdmin(req(await es()))).toMatchObject({ userId: "user-1", email: "a@example.test" });
    expect(await status(requireAdmin(req(await es({}, { alg: "RS256", kid: "rs", k: rsKey }))))).toBe(200);
  });
  it.each([
    ["wrong issuer", {}, { iss: "https://evil.example/auth/v1" }],
    ["wrong audience", {}, { aud: "anon" }],
    ["expired", {}, { exp: nowS() - 120 }],
    ["no sub", {}, { sub: null }],
    ["no iat", {}, { iat: false }],
    ["role anon", { role: "anon" }, {}],
    ["role service_role", { role: "service_role" }, {}],
    ["anonymous user", { is_anonymous: true }, {}],
    ["unknown kid", {}, { kid: "nope" }],
  ])("401 for %s", async (_n, over, opt) => {
    expect(await status(requireAdmin(req(await es(over as Record<string, unknown>, opt as never))))).toBe(401);
  });
  it("401 for missing, malformed, alg none and oversized Authorization", async () => {
    const none = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify(base_claims({ sub: "x" }))).toString("base64url")}.`;
    for (const r of [req(), req("a.b.c"), req(none), new Request("https://x/", { headers: { authorization: `Basic ${await es()}` } }), new Request("https://x/", { headers: { authorization: `Bearer ${"a".repeat(9000)}.b.c` } })]) {
      expect(await status(requireAdmin(r))).toBe(401);
    }
  });
  it("403 not_admin when super_admin is only in user_metadata", async () => {
    const r = await requireAdmin(req(await es({ app_metadata: { provider: "email" }, user_metadata: { role: "super_admin" } })));
    expect(r instanceof Response && r.status).toBe(403);
    expect(r instanceof Response && await r.json()).toEqual({ error: "not_admin" });
  });
  it("Approve needs a sign-in within 15 min: old amr -> 401 reauth_required", async () => {
    const old = await es({ amr: [{ method: "password", timestamp: nowS() - 3600 }] });
    const r = await requireRecentAdmin(req(old, "/api/proposals/p1/approve"));
    expect(r instanceof Response && r.status).toBe(401);
    expect(r instanceof Response && await r.json()).toEqual({ error: "reauth_required", maxAgeSec: 900 });
    expect(r instanceof Response && r.headers.get("www-authenticate")).toContain("insufficient_user_authentication");
    expect(await status(requireRecentAdmin(req(await es({ amr: undefined }))))).toBe(401);
    const refreshed = await es({ amr: [{ method: "password", timestamp: nowS() - 3600 }, { method: "token_refresh", timestamp: nowS() - 5 }] });
    const rr = await requireRecentAdmin(req(refreshed, "/api/proposals/p1/approve"));
    expect(rr instanceof Response && rr.status).toBe(401);
    expect(rr instanceof Response && await rr.json()).toEqual({ error: "reauth_required", maxAgeSec: 900 });
    expect(await status(requireRecentAdmin(req(await es())))).toBe(200);
    expect(await status(requireAdmin(req(old)))).toBe(200);   // other endpoints don't need step-up
  });
  it("HS256 is checked with the Auth server; role comes from the server's record, sub must match", async () => {
    const secret = new TextEncoder().encode("only-supabase-knows-this-secret-0123456789");
    const hs = await new SignJWT(base_claims()).setProtectedHeader({ alg: "HS256" }).setSubject("user-1")
      .setIssuer(`${base}/auth/v1`).setAudience("authenticated").setIssuedAt().setExpirationTime(nowS() + 3600).sign(secret);
    authUserReply = { status: 401, body: { msg: "invalid JWT" } };
    expect(await status(requireAdmin(req(hs)))).toBe(401);
    expect(authUserCalls.at(-1)).toBe("pk-test");
    authUserReply = { status: 200, body: { id: "user-1", email: "a@example.test", app_metadata: { role: "super_admin" } } };
    expect(await requireAdmin(req(hs))).toMatchObject({ userId: "user-1" });
    authUserReply = { status: 200, body: { id: "user-1", app_metadata: {} } };                 // demoted on the server
    expect(await status(requireAdmin(req(hs)))).toBe(403);
    authUserReply = { status: 200, body: { id: "someone-else", app_metadata: { role: "super_admin" } } };
    expect(await status(requireAdmin(req(hs)))).toBe(401);
    const hsExpired = await new SignJWT(base_claims()).setProtectedHeader({ alg: "HS256" }).setSubject("user-1")
      .setIssuer(`${base}/auth/v1`).setAudience("authenticated").setExpirationTime(nowS() - 600).sign(secret);
    const calls = authUserCalls.length;
    expect(await status(requireAdmin(req(hsExpired)))).toBe(401);
    expect(authUserCalls.length).toBe(calls);                                                 // no upstream call for junk
  });
  it("503 (not 401) when SUPABASE_URL is misconfigured, and the token is never logged", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await es();
    process.env.SUPABASE_URL = "https://abc.supabase.co/path";
    const r = await requireAdmin(req(t));
    process.env.SUPABASE_URL = base;
    expect(r instanceof Response && r.status).toBe(503);
    expect(JSON.stringify(spy.mock.calls)).not.toContain(t);
    spy.mockRestore();
  });
  it("verifyToken refuses undocumented algorithms", async () => {
    const { privateKey } = await generateKeyPair("EdDSA");
    const ed = await new SignJWT(base_claims()).setProtectedHeader({ alg: "EdDSA", kid: "es" }).setSubject("user-1")
      .setIssuer(`${base}/auth/v1`).setAudience("authenticated").setIssuedAt().setExpirationTime(nowS() + 60).sign(privateKey);
    expect(await verifyToken(ed)).toBeNull();
  });
});
