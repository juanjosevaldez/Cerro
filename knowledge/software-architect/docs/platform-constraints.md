# Platform constraints that shape the architecture

Each line is taken from an official page; details live in the other agents' knowledge folders.

| Constraint | Value | Source |
|---|---|---|
| Sync function limit | 60 s | https://docs.netlify.com/build/functions/configuration |
| Streaming function limit | 60 s, 20 MB | https://docs.netlify.com/build/functions/api |
| Background function | 15 min, 202 to caller, payload ≤ 256 KB, retries after 1 and 2 min | https://docs.netlify.com/build/functions/background-functions/ |
| Buffered payload | 6 MB | functions configuration |
| Custom headers | not applied to function responses; functions must return their own | https://docs.netlify.com/manage/routing/headers/ |
| Env var changes | need a new deploy | https://docs.netlify.com/build/functions/environment-variables |
| Blobs default consistency | eventual (≤ 60 s); strong is opt-in | https://docs.netlify.com/build/data-and-storage/netlify-blobs/ |
| Rate-limit rules (Free) | 2 per project, window ≤ 180 s | https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/ |
| Vite `VITE_*` variables | bundled into client code | https://vite.dev/guide/env-and-mode |
| Open-Meteo free tier | < 600/min, 5,000/h, 10,000/day; non-commercial; CC BY 4.0 | https://open-meteo.com/en/terms |
| Open-Meteo horizons | forecast 0–16 days, marine 0–8 days | https://open-meteo.com/en/docs, /docs/marine-weather-api |
| Claude API | Opus 5.5 default; forced tool_choice and prefill rejected; stream long requests | https://platform.claude.com/docs/en/about-claude/models/overview, /api/errors |
| GitHub multi-file commit | trees → commits → refs (fast-forward with `force: false`) | https://docs.github.com/en/rest/git/trees, /git/refs |

## Architectural consequences
1. Weather scoring runs in the browser (no function time or quota used per user) — ADR 0001.
2. Anything over ~50 s of model work goes to a background function with job state in Blobs (strong consistency).
3. Security headers for `/api/*` live in function code, not only in `netlify.toml`.
4. Secrets never use the `VITE_` prefix; the browser never talks to Anthropic or GitHub (CSP `connect-src` enforces it).
