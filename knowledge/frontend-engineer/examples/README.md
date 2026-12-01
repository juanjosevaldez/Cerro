# Examples for `frontend-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs frontend-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-streaming-chat-client.run.mjs` | Browser reads a real chunked SSE stream (events split mid-frame), renders with `textContent`, one polite announcement. |
| `02-day-card-reflow-and-a11y.run.mjs` | Day cards at 320 px and 200% text: no horizontal scroll, axe-clean, no HTML injection. |
| `sse-client.js / day-card.js` | The browser modules under test. |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs frontend-engineer`).
