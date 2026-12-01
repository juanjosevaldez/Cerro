---
name: http-resilience-caching
description: "Client-side fetching, retries and caching rules for Beach Day's Open-Meteo calls and offline support. Use when writing fetch code, cache keys, refresh intervals or offline fallbacks."
user-invocable: false
---

# HTTP resilience and caching

- Timeout every request (8 s) with `AbortController`. Retry once on network error or 5xx after 1–2 s with jitter. Never retry 4xx; show a clear error instead.
- Validate the response shape before use (array lengths match `hourly.time`); treat mismatches as errors, not zeros.
- Cache key = endpoint + sorted query string. One multi-beach request per API.
- Refresh at most every 30 minutes. Show "Updated N min ago" from the response time, not the device clock alone.
- Service worker: network-first for Open-Meteo with cache fallback (see the `pwa-platform` skill). The UI shows a stale/offline badge when serving cache.
- Never cache `/api/*` console responses.
- If marine data fails but forecast succeeds, still score using the available factors and mark waves and water temperature as unavailable.
- Respect the free-tier limits: no polling loops and no refetch on every render.
