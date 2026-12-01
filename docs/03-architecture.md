# 3. Architecture: static Netlify site + Netlify Functions

## 3.1 Overview

```
                         ┌──────────────────────── Netlify ────────────────────────┐
 Phone (PWA)             │                                                          │
 ┌──────────────┐  HTTPS │  CDN: static build (index.html, JS, CSS, icons,          │
 │ UI + scorer  │◄──────►│       manifest.webmanifest, sw.js, beaches.json,         │
 │ Service      │        │       agents.json  ← generated at build from .claude/agents)
 │ worker cache │        │                                                          │
 └──────┬───────┘        │  Functions (netlify/functions, TypeScript):              │
        │                │   /api/forecast        (optional proxy + CDN cache)      │
        │ direct         │   (sign-in: Supabase Auth, hosted; JWT checked per fn D7)│
        ▼                │   /api/agents          list agents (from agents.json)    │
 api.open-meteo.com      │   /api/agents/chat     Claude API, streamed (≤ 60 s)     │
 marine-api.open-meteo   │   /api/jobs/start      → background fn (≤ 15 min)        │
                         │   /api/jobs/:id        poll job status                    │
                         │   /api/proposals/:id/approve  → GitHub commit            │
                         │                                                          │
                         │  Netlify Blobs: sessions, rate-limit counters, jobs,     │
                         │                 proposals, audit log                     │
                         └───────────────┬───────────────────────┬──────────────────┘
                                         │                       │
                                 api.anthropic.com        api.github.com
                                 (ANTHROPIC_API_KEY)      (GITHUB_TOKEN, 1 repo)
                                                                 │ push to main
                                                                 ▼
                                                   Netlify continuous deploy (rebuild)
```

The **public Beach Day app needs no server at all**: the browser calls Open-Meteo directly (no key) and runs the scorer locally. Functions exist only for the Agent Console (and an optional forecast proxy).

## 3.2 Suggested repository layout

```
/                       netlify.toml, package.json, tsconfig.json
/src                    app code (UI, scorer, api clients)
  /scoring              pure scoring functions + unit tests
  /data/beaches.json
/public                 manifest.webmanifest, icons, sw.js (or generated)
/netlify/functions      one file per endpoint (*.mts)
/netlify/lib            shared server code: auth, rate limit, allow-list, github, anthropic
/scripts/build-agents.mjs   reads .claude/agents/*.md → dist/agents.json
/.claude/agents         agent definitions (Markdown + YAML frontmatter)
/docs                   this research
/tests                  unit, function, e2e (Playwright)
```

**Built (2026-12-01):** vanilla TypeScript + Vite multi-page, see [ADR 0001](adr/0001-vanilla-typescript-and-vite.md). The agent manifest is generated into `netlify/lib/_generated/` (not `dist/`). The original note follows: framework choice (vanilla + Vite, Preact, React, Svelte…) was open. Recommendation: **Vite + a light framework (Preact or Svelte)**, because bundle size matters on phones and Vite has first-class Netlify support (`@netlify/vite-plugin` runs functions inside the Vite dev server).

## 3.3 Netlify Functions facts that shape the design

From Netlify docs ([configuration defaults](https://docs.netlify.com/build/functions/configuration), [API reference](https://docs.netlify.com/build/functions/api), [background functions](https://docs.netlify.com/build/functions/background-functions/), [get started](https://docs.netlify.com/build/functions/get-started/)):

| Setting | Value |
|---|---|
| Directory | `netlify/functions/` (`hello.mts`, or `hello/index.mts`) |
| Signature | `export default async (req: Request, context: Context) => Response` and `export const config: Config = { path: "/api/..." }` |
| Routing | Default `/.netlify/functions/<name>`; with `config.path`, **only** the custom path works |
| Default region | `cmh` (US East, Ohio); configurable |
| Memory | 1024 MB default (up to 4096 MB on paid credit plans) |
| **Synchronous execution limit** | **60 s** (not configurable) |
| **Streaming** (return a `ReadableStream` body) | **60 s** execution, **20 MB** response |
| **Background** (`config.background: true` or `-background` file suffix) | **15 min**; client gets an immediate **202**; return value discarded; retried after 1 min then 2 min on error; available on Free, Personal, Pro and Enterprise |
| Scheduled | 30 s |
| Payload | 6 MB buffered; **256 KB** for background request/response |
| `context.waitUntil()` | Finish work after responding, still bounded by the function limit |

> **Discrepancy to note:** the older *Lambda compatibility* page still says streaming functions have a **10 s** limit; the current API reference and configuration table say **60 s**. Use the modern API (`export default`), and confirm with a 45 s test stream after the first deploy.

### Environment variables ([docs](https://docs.netlify.com/build/functions/environment-variables))

- Read with `process.env.NAME` (or `Netlify.env.get("NAME")`).
- Variables must include the **Functions** scope (scope selection is Pro+; otherwise all scopes apply).
- **A new deploy is required** for changed values: *"Each deploy uses the environment variable values that were set at the time of deployment."*
- Lambda-compatibility mode limits all variables to **4 KB** total; keep secrets short.
- Mark secrets as **secret** in the UI. **Never** prefix them with `VITE_` (or any bundler public prefix), which would inline them into the browser bundle.

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API (functions only) |
| `GITHUB_TOKEN` | Fine-grained PAT, this repo only (see [04](04-agent-console.md)) |
| `GITHUB_REPO` | `juanjosevaldez/Cerro` |
| `GITHUB_BRANCH` | `main` |
| `SUPABASE_URL` | Supabase project URL (public; build and functions), D7 |
| `SUPABASE_ANON_KEY` | Supabase anon key (public; build and functions), D7 |
| ~~`CONSOLE_PASSWORD_HASH`~~, ~~`SESSION_SECRET`~~ | Not used since D7 (Supabase replaced the password gate) |
| `AGENT_DAILY_BUDGET_USD` | Soft spend cap enforced in code |
| `JOB_RUNNER_SECRET` | Shared secret on the internal call from `/api/jobs/start` to the background function (background jobs are **not built yet**; not needed until they are) |

### Netlify Blobs ([docs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/))

- `@netlify/blobs`; `getStore(name)` is site-wide and survives deploys (use this), `getDeployStore` is per-deploy.
- `set`, `setJSON`, `get(key, { type: "json" })`, `getWithMetadata`, `delete`, `list({ prefix })`. Conditional writes `onlyIfNew` / `onlyIfMatch` (ETag) allow safe compare-and-set.
- **Eventually consistent by default** (propagates within 60 s). Use `getStore({ name, consistency: "strong" })` for jobs, proposals, sessions and rate-limit counters.
- Limits: store name 64 B, key 600 B, metadata 2 KB, object 5 GB. Functions in Go cannot use Blobs (we use TypeScript).

Stores: `sessions`, `ratelimit`, `jobs`, `proposals`, `audit`.

### Rate limiting ([docs](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/))

- Code-based: `export const config = { path, rateLimit: { windowLimit, windowSize, aggregateBy: ["ip", "domain"] } }`. `windowSize` max **180 s**. Over-limit requests get **429**.
- Plan limits on rules: **2 per project** on Free/Starter/Personal, 5 on Pro/Enterprise. Since D7 login is Supabase's, so they are spent on `/api/agents/chat` (20/60 s) and `/api/proposals/:id/approve` (10/60 s); enforce everything else (per-session daily quotas, token budget) in code with Blobs counters.

## 3.4 Weather data path

Two options; start with **A**.

- **A. Browser → Open-Meteo directly.** No function cost, rate limits apply per user IP, service worker caches responses. One request per API for all beaches (multi-coordinate), refreshed at most every 30 min.
- **B. `/api/forecast` proxy** with `Netlify-CDN-Cache-Control` / `Cache-Control: s-maxage=1800`. Every user gets one shared cached response per beach. Trade-off: all upstream calls then come from Netlify's IPs and count against one shared Open-Meteo quota, which the 30-minute CDN cache keeps small (12 beaches × 2 APIs × 48 refreshes/day ≈ 1,150 calls/day, well under 10,000). Switch to B if traffic grows, or if a paid Open-Meteo key is ever needed (a key must stay server-side).

## 3.5 Deploy flow

1. Netlify site linked to GitHub repo, production branch `main`, build command `npm run build` (runs `scripts/build-agents.mjs`, then the unit and function tests, then `vite build`, so a failing test stops a bad commit from replacing the live site; see decision D3), publish dir `dist`.
2. Every push to `main` triggers a production deploy; pull requests get Deploy Previews.
3. Agent-approved changes are commits to `main` made by the approve function → they trigger the same deploy (see [04](04-agent-console.md)). A Netlify **build hook** is not needed for that, but can be used to force a redeploy after rotating environment variables.
4. Rollback: Netlify keeps previous deploys and can publish an older one instantly; Git history allows `git revert`.

### netlify.toml sketch

Netlify applies these custom headers only to static files. Function responses don't get them, so every function returns its own security headers. Source: https://docs.netlify.com/manage/routing/headers/

```toml
[build]
  command = "npm run build"
  publish = "dist"

[functions]
  directory = "netlify/functions"
  node_bundler = "esbuild"

[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; connect-src 'self' https://api.open-meteo.com https://marine-api.open-meteo.com; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(self)"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Content-Type = "application/manifest+json"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"
```

## Sources

- Netlify Functions overview — https://docs.netlify.com/build/functions/overview/
- Get started with functions — https://docs.netlify.com/build/functions/get-started/
- Functions API reference — https://docs.netlify.com/build/functions/api
- Functions configuration (limits table) — https://docs.netlify.com/build/functions/configuration
- Background functions — https://docs.netlify.com/build/functions/background-functions/
- Lambda compatibility (older streaming limit) — https://docs.netlify.com/build/functions/lambda-compatibility/
- Environment variables and functions — https://docs.netlify.com/build/functions/environment-variables
- Netlify Blobs — https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Rate limiting — https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
- Functions usage and billing (memory) — https://docs.netlify.com/build/functions/usage-and-billing
