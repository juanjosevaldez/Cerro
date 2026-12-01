# Terms, limits, attribution and caching

Sources: https://open-meteo.com/en/terms (read 2026-12-01); model update frequencies from https://open-meteo.com/en/docs.

## Free non-commercial use
- Limits: **< 600 calls/minute, 5,000/hour, 10,000/day, 300,000/month**.
- Commercial use includes "websites or apps that have subscriptions or display advertisements", "commercial products or promotional activities" and "undisclosed research at commercial entities". Beach Day must stay ad-free and free, or move to a paid plan.
- No API key on the free tier.

## Attribution
Data is licensed **CC BY 4.0**. Show "Weather data by Open-Meteo.com" with a link on every forecast screen.

## Caching (our rules, grounded in the docs)
- The models covering Florida update about **hourly** (NCEP GFS Seamless, RRFS: "Every hour"). Refreshing more often than every 30 minutes gains nothing. Use a 30-minute cache TTL.
- One request per API for all beaches (multi-coordinate) keeps us far below the limits: all 12 beaches in one request, 2 APIs, at most 48 refreshes a day = 96 calls a day per user at worst.
- Cache key = full URL with sorted query parameters. Store the time fetched and show "Updated N min ago".
- On network failure serve the cached response marked stale; on HTTP 400 do not retry (the request is wrong).
