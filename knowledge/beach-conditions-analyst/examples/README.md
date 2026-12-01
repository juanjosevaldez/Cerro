# Examples for `beach-conditions-analyst`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs beach-conditions-analyst`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-hour-gates-and-ramps.run.ts` | Gates (storm + hour after, heat ≥ 103 °F), ramp edges, onshore wind, missing marine data. |
| `02-real-day-verdict.run.ts` | Scores the real 2026-12-01 South Beach day: 80 "good", best 9 am–12 pm; the comfort caps (and NaN-skip rule) hold a grey day below "great". |
| `03-reasons-and-uv-advice.run.ts` | Reasons from weakest factors; EPA-band UV advice; never says "safe to swim". |
| `scoring.ts` | Reference implementation of the scoring model (used by other agents' examples). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs beach-conditions-analyst`).
