# Examples for `netlify-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs netlify-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-validate-netlify-toml.run.mjs` | Parses `netlify.toml` and checks CSP, manifest type, `sw.js` caching, no secrets. |
| `02-function-with-own-headers.run.ts` | Modern handler that sets its own security headers (Netlify headers don't apply to functions); `config` with `rateLimit`. |
| `03-blobs-compare-and-set.run.ts` | Blobs patterns with an in-memory fake of the documented API: create-once, idempotent background job, single-use approve. |
| `netlify.toml` | Example config validated by example 01. |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs netlify-engineer`).
