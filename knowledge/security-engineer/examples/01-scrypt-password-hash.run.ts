// Example 1: hash and verify a password with scrypt at OWASP's parameters (N=2^17, r=8, p=1).
// SUPERSEDED by D7 and ADR 0002: the console stores no password hash (Supabase Auth handles passwords). Kept only as a reference.
import assert from "node:assert/strict";
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const N = 2 ** 17, r = 8, p = 1, KEYLEN = 64;
const MAXMEM = 256 * 1024 * 1024;   // 128*N*r = 128 MiB needed; Node's default limit is 32 MiB

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw.normalize("NFKC"), salt, KEYLEN, { N, r, p, maxmem: MAXMEM });
  return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, n, rr, pp, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(pw.normalize("NFKC"), Buffer.from(saltB64, "base64"), expected.length,
    { N: Number(n), r: Number(rr), p: Number(pp), maxmem: MAXMEM });
  return actual.length === expected.length && timingSafeEqual(actual, expected);   // constant-time compare
}

const t0 = Date.now();
const stored = await hashPassword("correct horse battery staple sunscreen");
const ms = Date.now() - t0;
assert.match(stored, /^scrypt\$131072\$8\$1\$[A-Za-z0-9+/=]{24}\$[A-Za-z0-9+/=]{88}$/);
assert.equal(await verifyPassword("correct horse battery staple sunscreen", stored), true);
assert.equal(await verifyPassword("correct horse battery staple sunscreen!", stored), false);
// Same password -> different hash (unique salt per hash).
assert.notEqual(await hashPassword("x"), await hashPassword("x"));
// Without raising maxmem, OWASP-strength scrypt fails on Node's default limit: a real gotcha.
await assert.rejects(scryptAsync("x", randomBytes(16), 64, { N, r, p }), /memory limit/i);
console.log(`ok: scrypt N=2^17 hash in ${ms} ms; stored form: scrypt$N$r$p$salt$hash`);
