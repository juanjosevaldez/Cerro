# Examples for `qa-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs qa-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-mobile-e2e-mocked-open-meteo.run.mjs` | iPhone 13 and Pixel 7 with `page.route` serving the recorded fixture; Florida day correct even in Tokyo time; charset lesson. |
| `02-axe-accessibility-scan.run.mjs` | axe WCAG 2.0–2.2 A/AA scan: good page clean, bad page caught; documents what axe misses. |
| `03-unit-tests-node-test.run.mjs` | Deterministic unit tests: storm gating, DST day with 23 hours, out-of-window rain, no NaN. |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs qa-engineer`).
