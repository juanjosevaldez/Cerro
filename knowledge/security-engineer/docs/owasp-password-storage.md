# OWASP: password storage

> Reference only since D7: the console uses Supabase Auth, so Beach Day stores no passwords or password hashes. Keep for the day we handle passwords ourselves.

Source: OWASP Password Storage Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (read 2026-12-01)

Recommended parameters (minimums, equivalent options):
- **Argon2id**: m=47104 (46 MiB), t=1, p=1 · m=19456 (19 MiB), t=2, p=1 · m=12288, t=3 · m=9216, t=4 · m=7168, t=5.
- **scrypt**: N=2^17 (128 MiB), r=8, p=1 · N=2^16 (64 MiB), r=8, p=2 · N=2^15, r=8, p=3 · N=2^14, r=8, p=5 · N=2^13, r=8, p=10.
- **bcrypt**: "The work factor should be as large as verification server performance will allow, with a minimum of 10."
- **PBKDF2-HMAC-SHA256**: 600,000 iterations (SHA512: 220,000; SHA1 legacy only).
- Salt: "A unique salt must be added to each password to prevent attackers from using precomputed lookup tables like rainbow tables."
- Pepper: "Consider using a pepper to provide additional defense in depth (though alone, it provides no additional secure characteristics)."

## Beach Day choice (superseded by D7 and ADR 0002: the console stores no password hash, `CONSOLE_PASSWORD_HASH` is retired)
Node's built-in `crypto.scrypt` with **N=2^17, r=8, p=1**, a 16-byte random salt, 64-byte key. This needs `maxmem` above Node's 32 MiB default (128 × N × r ≈ 128 MiB, so set 256 MiB); Netlify functions have 1024 MB. Store `scrypt$N$r$p$saltB64$hashB64` in `CONSOLE_PASSWORD_HASH`. Compare with `crypto.timingSafeEqual` (constant time; OWASP's page does not cover comparison, Node's docs do).
