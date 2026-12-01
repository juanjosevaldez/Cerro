---
name: netlify-platform
description: "Netlify configuration for Beach Day on the Free plan: netlify.toml, build, functions routing, region and memory, environment variables, headers, deploys and rollbacks. Use when changing build or deploy settings, headers or environment variables."
user-invocable: false
---

# Netlify platform

Reference: `docs/03-architecture.md`. Plan: **Free** (decision D4).

- Build: `npm run build` (agent manifest, then tests, then Vite) → publish `dist`. Functions in `netlify/functions`, bundled with esbuild.
- Production branch `main`. Every push to `main` deploys to production, including Approve commits (D3). Pull requests get Deploy Previews.
- Routing: functions set `config.path` (e.g. `/api/agents/chat`); with a custom path the default `/.netlify/functions/<name>` URL is off.
- Defaults: region `cmh` (US East); memory 1024 MB (fixed on Free).
- Environment variables:
  - Names: `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH`, `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET`, `AGENT_DAILY_BUDGET_USD`, `JOB_RUNNER_SECRET`.
  - Mark secrets as secret. Free plan cannot choose scopes, so they are also visible to builds: never echo them.
  - **Changing a value needs a new deploy.**
- **Custom headers in `netlify.toml` apply only to static files, not to function responses** (Netlify docs). Every function sets its own `content-security-policy`, `x-content-type-options`, `cache-control: no-store` and `referrer-policy`.
- Headers in `netlify.toml` (static files): CSP (`connect-src` limited to self and the two Open-Meteo hosts), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, manifest content type, `sw.js` no-cache.
- Rollback: Deploys → publish a previous deploy (instant), then `git revert` the bad commit so `main` matches.
- Never change site settings through the UI without recording it in `docs/03-architecture.md`.
