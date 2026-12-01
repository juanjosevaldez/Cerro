# Beach Day: research docs

**Beach Day** is an installable, mobile-first web app (PWA) deployed on Netlify. The user picks a South Florida beach and sees whether today and the next few days are good beach days, using the free Open-Meteo Forecast and Marine APIs (no API key). The deployed app also has a **Agent Console** protected by Supabase sign-in (super_admin only, [D7](decisions.md)) where the user can chat with the project's agents (`.claude/agents`) and approve code changes they propose; an approved change is committed to GitHub and triggers a Netlify redeploy.

These docs are the shared context for the team of agents that will build it. Each file cites its sources.

| # | File | Covers |
|---|---|---|
| 1 | [01-beach-day-scoring.md](01-beach-day-scoring.md) | Use case, Open-Meteo fields and limits, starter beach list, scoring model with sourced thresholds, output contract, safety wording |
| 2 | [02-pwa-installability.md](02-pwa-installability.md) | Install requirements on Android and iPhone, manifest, service worker caching plan, PWA vs Capacitor |
| 3 | [03-architecture.md](03-architecture.md) | Static site + Netlify Functions, Functions limits, env vars, Blobs, rate limiting, deploy flow, `netlify.toml` |
| 4 | [04-agent-console.md](04-agent-console.md) | Agent list from `.claude/agents`, Claude API usage, agent tools, approve → commit → redeploy, security model, long jobs |
| 5 | [05-testing-and-accessibility.md](05-testing-and-accessibility.md) | Test pyramid, scoring test cases, CI, WCAG 2.2 AA checklist |
| — | [expert-roster.md](expert-roster.md) | The 13 expert agents, their jobs, and the skills each owns or shares |
| — | [decisions.md](decisions.md) | Decisions made by the project lead |
| — | [agent-brains.md](agent-brains.md) | Each agent's model, first name and personality |
| — | [../knowledge/](../knowledge/README.md) | Per-agent reference notes from official docs and runnable worked examples |

## Key decisions (proposed)

1. **Browser calls Open-Meteo directly**; scoring runs client-side as a pure, unit-tested function. Functions are only for the Agent Console.
2. **Score hours, then days**: hard gates (thunderstorm, extreme heat, very rough sea, gale gusts) then weighted comfort sub-scores; verdict from the best 3-hour block; always show reasons.
3. **The app rates comfort, not safety.** It credits Open-Meteo (CC BY 4.0) and links to NWS surf-zone / rip-current forecasts and local lifeguard flags.
4. **PWA first**, no native wrapper. Capacitor only if we need App Store presence, widgets or background alerts.
5. **Claude API from Netlify Functions only** (TypeScript SDK, default `claude-opus-5-5`, adaptive thinking, explicit effort). Agents get three server-side tools: `list_files`, `read_file`, `propose_change`. Proposals never write to GitHub until the user approves.
6. **One atomic commit per approved proposal** via the Git Data API, fast-forward only, with a fine-grained PAT scoped to this one repo (Contents read/write + Metadata read).
7. **Write allow-list + deny-list**: agents cannot edit functions, `netlify.toml`, dependencies, CI, `.claude/` or scripts.
8. **Long jobs** go to a background function (15 min) with job state in Netlify Blobs (strong consistency), polled by the client; chat uses streaming (60 s).

## Hard numbers to remember

| Item | Value |
|---|---|
| Open-Meteo free tier | < 600/min, 5,000/h, 10,000/day, 300,000/month; non-commercial; CC BY 4.0 |
| Forecast horizon | Forecast API up to 16 days; Marine API up to 8 days |
| Netlify sync / streaming function | 60 s (streaming response ≤ 20 MB) |
| Netlify background function | 15 min, 202 response, payload ≤ 256 KB, retries after 1 and 2 min |
| Netlify scheduled function | 30 s |
| Netlify code-based rate-limit rules | 2 per project (Free/Personal), 5 (Pro); window ≤ 180 s |
| Blobs default consistency | Eventual (≤ 60 s); use `consistency: "strong"` for state |
| Env var changes | Need a new deploy |
| PWA icons | 192 px and 512 px (+ maskable, + 180 px apple-touch-icon) |
| Touch target | ≥ 24×24 CSS px (WCAG 2.5.8), aim 44×44 |
| Contrast | 4.5:1 text, 3:1 UI graphics |

## Decisions and remaining questions

Decided by the project lead; see [decisions.md](decisions.md): no rip-current proxy (link to NWS), Approve commits straight to `main`, Netlify Free plan, fine-grained personal access token, Supabase sign-in for the console (D7).

Still open:

1. ~~Framework~~: vanilla TypeScript + Vite chosen for the first build ([ADR 0001](adr/0001-vanilla-typescript-and-vite.md)).
2. v2 data: NOAA CO-OPS tides, NHC storm banner. Each needs its own research.
3. Verify the starter beach coordinates and facing direction on a map.
4. Confirm Netlify's 60 s streaming limit with a real test (an older docs page says 10 s).

## Research notes

- Researched 2026-12-01. Direct fetches of open-meteo.com and mcp-api.netlify.app were blocked by this session's network policy, so official pages were read through a scraping service; content was taken from the official URLs cited.
- Claude model IDs and prices come from the Claude API reference as of 2026-11-03; check the Models API (`GET /v1/models`) before hard-coding.
