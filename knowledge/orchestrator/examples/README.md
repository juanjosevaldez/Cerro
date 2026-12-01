# Examples for `orchestrator`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs orchestrator`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-validate-wave-plan.run.mjs` | Validates `plan-today-screen.json`: real agent ids, no file clashes in a wave, dependency order, required reviews. |
| `02-delegation-brief.md` | Weak vs good self-contained brief. |
| `03-routing-handoffs.md` | Turning an expert's `## Handoffs` into the next wave. |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs orchestrator`).
