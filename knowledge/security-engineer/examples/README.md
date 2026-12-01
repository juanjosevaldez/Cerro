# Examples for `security-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs security-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-scrypt-password-hash.run.ts` | OWASP scrypt (N=2^17, r=8, p=1) hash + constant-time verify; proves Node's default `maxmem` makes it fail. |
| `02-session-cookie-and-csrf.run.ts` | HMAC-signed expiring session cookie; CSRF blocked by Fetch Metadata, Origin and custom header. |
| `03-path-allowlist.run.ts` | Write allow-list + deny-list with 16 hostile paths (traversal, encodings, dotfiles, functions). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs security-engineer`).
