# Examples for `software-architect`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs software-architect`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-adr-0001-score-in-browser.md` | A complete ADR (Nygard sections + alternatives). |
| `02-contract-check.run.ts` | Runtime guard for the `DayResult` contract, run on real scorer output; 5 breaks caught. |
| `03-boundary-check.run.mjs` | Architecture fitness check: browser→server imports, scorer purity, hosts outside CSP (on `sample-tree/`). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs software-architect`).
