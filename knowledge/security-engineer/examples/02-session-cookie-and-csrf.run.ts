// Example 2: signed session cookie + layered CSRF checks for state-changing /api requests.
// SUPERSEDED by D7 and ADR 0002 (cookie part): the console now authenticates with a Supabase JWT sent as `Authorization: Bearer`, not a cookie, so there is no
// SESSION_SECRET. This example stays as a reference for signed cookies; the Origin / Fetch Metadata checks still apply to /api POSTs.
import assert from "node:assert/strict";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const SECRET = randomBytes(32);              // would be a Netlify secret if we used cookies (retired by D7)
const SITE = "https://beach-day.netlify.app";

const sign = (v: string) => createHmac("sha256", SECRET).update(v).digest("base64url");
const safeEq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function issueSession(nowMs: number): { id: string; cookie: string } {
  const id = randomBytes(16).toString("base64url");           // 128 bits (OWASP minimum is 64)
  const exp = nowMs + 8 * 3600_000;                           // 8 h absolute
  const value = `${id}.${exp}`;
  return { id, cookie: `session=${value}.${sign(value)}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=28800` };
}

export function readSession(cookieHeader: string | null, nowMs: number): string | null {
  const m = cookieHeader?.match(/(?:^|;\s*)session=([^;]+)/);
  if (!m) return null;
  const [id, exp, mac] = m[1].split(".");
  if (!id || !exp || !mac || !safeEq(mac, sign(`${id}.${exp}`))) return null;
  if (nowMs > Number(exp)) return null;
  return id;                                                   // then check Blobs: sessions/s/{id} exists, idle < 30 min
}

export function csrfOk(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;            // Fetch Metadata
  if (req.headers.get("origin") !== SITE) return false;        // Origin verification
  return req.headers.get("x-requested-with") === "beach-day";  // custom header for JSON APIs
}

const now = Date.UTC(2026, 11, 1, 15);
const s = issueSession(now);
assert.match(s.cookie, /HttpOnly; Secure; SameSite=Strict; Path=\/api; Max-Age=28800$/);
const cookieHeader = "theme=dark; " + s.cookie.split(";")[0];
assert.equal(readSession(cookieHeader, now), s.id);
assert.equal(readSession(cookieHeader, now + 9 * 3600_000), null);                     // expired
assert.equal(readSession(cookieHeader.replace(/.$/, (c) => (c === "A" ? "B" : "A")), now), null); // tampered MAC
assert.equal(readSession(null, now), null);

const post = (h: Record<string, string>) => new Request(`${SITE}/api/proposals/p_1/approve`, { method: "POST", headers: h });
assert.equal(csrfOk(post({ origin: SITE, "sec-fetch-site": "same-origin", "x-requested-with": "beach-day" })), true);
assert.equal(csrfOk(post({ origin: "https://evil.example", "x-requested-with": "beach-day" })), false);
assert.equal(csrfOk(post({ origin: SITE, "sec-fetch-site": "cross-site", "x-requested-with": "beach-day" })), false);
assert.equal(csrfOk(post({ origin: SITE })), false);                                     // a plain HTML form can't add the header
console.log("ok: signed, expiring session cookie; CSRF blocked for cross-site, wrong origin, missing header");
