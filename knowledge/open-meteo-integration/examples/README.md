# Examples for `open-meteo-integration`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs open-meteo-integration`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-build-request-urls.run.ts` | Builds one Forecast and one Marine URL for several beaches; stable cache key; rejects forecast_days the API would reject. |
| `02-parse-responses.run.ts` | Parses the **real recorded** responses: list for several beaches, index alignment, `"mp/h"` units, SST in °C, error body. |
| `03-fetch-cache-retry.run.ts` | Fetch wrapper: timeout, one retry on 5xx/network, no retry on 400, 30-minute cache, stale fallback offline. |
| `fixtures/` | Real Open-Meteo responses recorded 2026-12-01 (forecast for 2 beaches, marine for South Beach, a 400 error). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs open-meteo-integration`).
