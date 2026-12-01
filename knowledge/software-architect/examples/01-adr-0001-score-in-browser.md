# ADR 0001: Score beach days in the browser

- **Status:** Proposed (example of what a good ADR looks like)
- **Date:** 2026-12-01
- **Serves:** D1 (static front end + Netlify Functions, no other servers)

## Context
- Every user needs a verdict for up to 12 beaches × 7 days. Inputs are public Open-Meteo data (no key).
- Netlify Functions on the Free plan (D4) cost invocations and run ≤ 60 s; Open-Meteo's free tier is < 10,000 calls/day.
- The scorer is pure arithmetic over about 24 hourly values per day (see `knowledge/beach-conditions-analyst/examples/scoring.ts`).

## Decision
The browser fetches Open-Meteo directly (one multi-coordinate request per API) and runs the pure scorer locally. No function sits in the weather path.

## Alternatives considered
1. **Proxy + score in a function, cached at the CDN.** One shared quota for all users, function cost per cache miss, one more thing to secure. Better if a paid Open-Meteo key is ever needed (keys must stay server-side).
2. **Pre-compute scores in a scheduled function into Blobs.** Scheduled functions are limited to 30 s, and it adds staleness and a storage contract for little gain.

## Consequences
- + Works offline from the service worker cache; zero server cost for the main feature.
- + Each user's calls count against their own IP's Open-Meteo limits.
- − The scorer ships in the bundle (small). Threshold changes need a deploy (fine: they also need tests).
- − If Open-Meteo changes CORS or requires a key, revisit (alternative 1).
- CSP `connect-src` must list `api.open-meteo.com` and `marine-api.open-meteo.com` and nothing else external.
