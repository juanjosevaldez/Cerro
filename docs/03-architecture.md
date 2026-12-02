# 3. Architecture: static Netlify site + Netlify Functions

Owner: `software-architect`. Last updated 2026-12-01 (wave 2) to match the build. Decision records: [ADR index](#38-decision-records). Project-lead decisions: [decisions.md](decisions.md) (D1–D7).

## 3.1 Overview (as built)

```
                         ┌──────────────────────── Netlify ─────────────────────────┐
 Phone (PWA)             │  CDN: static Vite build in dist/                           │
 ┌──────────────┐  HTTPS │   index.html, how-it-works/, resources/, guide/,           │
 │ UI + scorer  │◄──────►│   console/, offline.html, assets/*.js|css, icons,          │
 │ (in browser) │        │   manifest.webmanifest, sw.js, _headers (CSP, generated)   │
 │ Service      │        │                                                            │
 │ worker cache │        │  Functions (netlify/functions/*.mts), console only:        │
 └──┬────────┬──┘        │   GET  /api/agents                    agent list           │
    │        │           │   POST /api/agents/chat               Claude, SSE (≤ 50 s) │
    │direct  │console    │   GET  /api/proposals/:id             diff view            │
    ▼        ▼ sign-in   │   POST /api/proposals/:id/approve     → commit (step-up)   │
 api.open-meteo.com      │   POST /api/proposals/:id/reject                           │
 marine-api.open-meteo   │  every function: requireAdmin (Supabase JWT, super_admin)  │
             <project>.supabase.co ◄───── JWKS / auth/v1/user (from functions) ──────┤
 (Supabase Auth, hosted, D7)            │                                            │
                         │  Netlify Blobs (strong): ratelimit, proposals, audit       │
                         └───────────────┬───────────────────────┬────────────────────┘
                                         │                       │
                                 api.anthropic.com        api.github.com
                                 (ANTHROPIC_API_KEY)      (GITHUB_TOKEN, 1 repo, D5)
                                                                 │ fast-forward main (D3)
                                                                 ▼
                                                   Netlify continuous deploy (rebuild)
```

- **The public Beach Day app needs no server.** The browser calls Open-Meteo directly (no key) and scores locally (rationale in §3.4 and in the worked example `knowledge/software-architect/examples/01-adr-0001-score-in-browser.md`).
- **Functions exist only for the Agent Console** (D1). There is no `/api/forecast` proxy.
- **The only hosts the browser contacts** are self, `api.open-meteo.com` and `marine-api.open-meteo.com`, plus the Supabase project origin (console sign-in, D7).
  - The browser **never** contacts `api.anthropic.com` or `api.github.com`.
  - CSP `connect-src` enforces this (§3.5). `github.com` appears in the browser only as a link to the commit.
- **Not built:** background jobs, `/api/jobs/*`, server-side chat sessions ([ADR 0003](adr/0003-bounded-streaming-chat-no-background-jobs.md)), and the password gate (replaced by Supabase, D7).

## 3.2 Repository layout and module boundaries

```
/                         netlify.toml, package.json (+ lockfile), tsconfig.json, vite.config.ts, vitest/playwright configs
index.html, */index.html  Vite multi-page entries (ADR 0001); offline.html
/src                      browser code only
  /scoring                PURE scorer: types.ts (contracts), score.ts. No I/O, clock, DOM or locale.
  /api/open-meteo.ts      Open-Meteo Forecast + Marine client, 30-min localStorage cache
  /ui/day-view.ts         Today card and day list (textContent only)
  /console                Agent Console page: main.ts (supabase-js), sse.ts, diff.ts
  /pages/static.ts, pwa.ts, copy.ts, main.ts, /data/beaches.json, /styles
/public                   manifest.webmanifest, icons, sw.js (template; postbuild fills version + precache list)
/netlify/functions        one thin file per endpoint (*.mts)
/netlify/lib              shared server code: auth, http (headers, errors, origin), env, store (Blobs),
                          cost (quotas), chat, agent-tools, allowlist, github, proposals, agents-data
  /_generated             agents.json + agents-prompts.json (built from .claude/agents; bundled into functions, never into dist/)
/scripts                  build-agents.mjs, lint.mjs, postbuild.mjs, local mocks/demo, make-icons.mjs
/tests                    unit/ (vitest), functions/ (vitest, mocked Claude/GitHub/Supabase), e2e/ (Playwright + axe)
```

Dependency rules (enforced by `scripts/lint.mjs`, which runs in `npm run build`):

| Rule | Enforcement |
|---|---|
| `src/**` never imports `netlify/**` | lint |
| `src/scoring/**` is pure: no `fetch`, storage, DOM, `Date.now`/`new Date` | lint, plus `import type` only into the scorer |
| No `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write` in `src/` | lint |
| No `process.env` / `import.meta.env.VITE_*` in `src/`; Vite `envPrefix` is `BEACHDAY_PUBLIC_` | lint + `vite.config.ts` |
| Supabase URL and anon key reach the browser only through `define` in the console bundle | `vite.config.ts` |
| Functions log no environment variables | lint |
| `src/**` names no external `https://` host except `api.open-meteo.com` and `marine-api.open-meteo.com` (fetched) and `github.com` (commit links only, never fetched); the Supabase origin comes from build-time `define`, not a literal | lint |
| Direction: `ui` → `scoring` (types, `formatHour`); `api` → `scoring/types`; `main` wires `api` → `scoring` → `ui` | review |

## 3.3 Contracts

- **`DayResult` (scorer → UI)**, `src/scoring/types.ts`:
  - The fields from `docs/01` §1.5: `date`, `verdict`, `score`, `bestWindow`, `reasons`, `uvMax`, `uvAdvice`, `waveFtMax`, `waterTempF`, `confidence` and `hours: HourResult[]`.
  - Plus `dailyAverage`, the "also expose the daily average" output from §1.4.
  - Plus optional `insufficientData: true` (wave 2, `beach-conditions-analyst`): the beach window has fewer than 3 forecast hours, for example a forecast day cut off at the horizon. The day then has `verdict: "no-go"`, score 0, `bestWindow: null` and the single reason "Not enough forecast hours", but it means **missing data, not bad weather**. The field is omitted otherwise. Consumers must check it before rendering the verdict; `src/ui/day-view.ts` does (badge `data-verdict="insufficient"`). Scoring rules: `docs/01` (owner `beach-conditions-analyst`).
  - Invariants: score is an integer 0–100 and never NaN; `no-go` ⇔ score 0; 1–3 reasons; date is `YYYY-MM-DD` in `America/New_York`.
  - Checked on 2026-12-01 against the real scorer with the Open-Meteo fixtures (with and without marine data) using `knowledge/software-architect/examples/contracts.ts`.
- **`DayIn` / `HourIn` (API client → scorer).**
  - Local-time strings, never parsed with `Date`.
  - Units are in the names (`feelsF`, `windMph`, `waveFt`, `sstF`). Sea-surface temperature is converted °C → °F in the client.
  - Marine fields are optional (missing beyond the 8-day marine horizon or on error), and the weights re-normalise.
- **Console HTTP API.**
  - JSON with `{ error, detail? }` on failure. Approve can also return 401 `{ "error": "reauth_required", "maxAgeSec": 900 }` (sign-in older than 15 minutes, `docs/04` §4.5); the client must ask the user to sign in again, then retry.
  - Chat streams SSE events: `text`, `tool`, `proposal`, `discard`, `notice`, `continue`, `error`, `done`. Meanings and order: `docs/04` §4.2 "As built".
  - Proposal shape: `publicProposal()` in `netlify/lib/proposals.ts`. Statuses: `pending`, `approving`, `committed`, `rejected`, `stale`, `expired`.

## 3.4 Weather data path (option A, built)

- Browser → Open-Meteo directly. There is one multi-coordinate request per API (Forecast and Marine) for all beaches, with `timezone=America/New_York`.
- **Caching:**
  - `src/api/open-meteo.ts` keeps the last good response in `localStorage` for 30 minutes.
  - The service worker caches Open-Meteo network-first.
  - When offline, the cached forecast is shown with an "offline" status.
- **Failures:** if Marine fails, scores re-normalise without waves and water, and confidence is "low". If Forecast fails, the app falls back to the cache, then shows an error.
- **Option B (`/api/forecast` proxy with a CDN cache) was not built.**
  - Switch to it if traffic grows past Open-Meteo's per-IP free tier, or if a paid key is ever needed (a key must stay server-side).
  - Volume estimate: 12 beaches × 2 APIs × 48 refreshes/day ≈ 1,150 calls/day, well under 10,000.
  - It would need a function, a CSP change and an ADR.

## 3.5 Netlify Functions facts and how the build uses them

From Netlify docs ([configuration](https://docs.netlify.com/build/functions/configuration), [API reference](https://docs.netlify.com/build/functions/api), [background functions](https://docs.netlify.com/build/functions/background-functions/)):

| Setting | Value | Used how |
|---|---|---|
| Directory | `netlify/functions/` | 5 files, `*.mts` |
| Signature | `export default async (req: Request, context: Context) => Response` + `export const config: Config = { path, method }` | All functions. With `config.path`, only the custom path works |
| Region / memory | `cmh` (US East); 1024 MB (fixed on Free, D4) | defaults |
| **Synchronous limit** | **60 s** | proposals, approve, reject, agents |
| **Streaming** | **60 s**, 20 MB | chat: self-imposed 50 s for the turn (Claude rounds and tool GitHub calls share one abort signal; 8 s per GitHub request), ≤ 4 tool rounds, `continue` event on timeout (ADR 0003) |
| **Background** | 15 min, 202, 256 KB payload, retries | **not used yet** (ADR 0003) |
| Scheduled | 30 s | not used |
| `context.waitUntil()` | work after responding | audit writes on approve and reject |

> The older Lambda-compatibility page says streaming is limited to 10 s. The modern API reference says 60 s. Confirm with a 45 s test stream after the first deploy.

### Headers
- **Static files:**
  - `netlify.toml` sets `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options` for `/*`, the manifest content type, `sw.js` `no-cache`, and immutable caching for `/assets/*`.
  - The **Content-Security-Policy is not in `netlify.toml`.** `scripts/postbuild.mjs` generates it at build time into `dist/_headers`:
    - `connect-src 'self' https://api.open-meteo.com https://marine-api.open-meteo.com <Supabase origin>`;
    - the Supabase origin is taken from `SUPABASE_URL` and must be https on Netlify (D7).
  - Adding any browser-contacted host means changing `postbuild.mjs` deliberately and recording it here.
- **Functions:** Netlify does not apply custom headers to function responses ([docs](https://docs.netlify.com/manage/routing/headers/)). Every function response goes through `netlify/lib/http.ts` `SECURITY_HEADERS`: `cache-control: no-store`, CSP `default-src 'none'; frame-ancestors 'none'`, `nosniff`, `referrer-policy: no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-origin`.

### Environment variables ([docs](https://docs.netlify.com/build/functions/environment-variables))
- A changed value needs a new deploy.
- On the Free plan, scopes can't be chosen, so secrets are also visible to builds (D4). Never print them.
- Never use a `VITE_` prefix.

| Variable | Secret | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | Claude API (functions only) |
| `GITHUB_TOKEN` | yes | Fine-grained PAT, this repo only, Contents RW + Metadata R (D5) |
| `GITHUB_REPO` / `GITHUB_BRANCH` | no | `juanjosevaldez/Cerro` / `main` (validated in `env.ts`) |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | no (public) | Build (CSP, console bundle) and functions (JWT verification), D7 |
| `AGENT_DAILY_BUDGET_USD` | no | Daily USD cap for chat, enforced in code (default 5) |
| `CONSOLE_ALLOWED_ORIGIN` | no | Optional extra allowed `Origin` (custom domain) |
| ~~`CONSOLE_PASSWORD_HASH`~~, ~~`SESSION_SECRET`~~ | — | Not used since D7 |
| ~~`JOB_RUNNER_SECRET`~~ | — | Not needed until background jobs exist (ADR 0003) |
| `BEACHDAY_TEST_MODE`, `ANTHROPIC_BASE_URL`, `GITHUB_API_URL` | — | **Local tests only.** Ignored on Netlify; the build fails if test mode is set there |

### Netlify Blobs ([docs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/))
- The default is eventual consistency (≤ 60 s). Every store here is opened with `consistency: "strong"` through `netlify/lib/store.ts`.
- **Stores** ([ADR 0004](adr/0004-blobs-state-layout.md)): `ratelimit` (per-user chat and token counters, site-wide spend and proposal counters), `proposals` (`p_{uuid}`, with `approvingAt` for stuck-approve recovery) and `audit` (append-only).
- **No `sessions` or `jobs` store.** Supabase owns sign-in, chat history is client-side, and jobs are not built.
- Users are referenced by Supabase `sub` only. No email, IP, token or secret goes in Blobs.
- Status changes are compare-and-set: ETag `onlyIfMatch`, create with `onlyIfNew`. Approve is single-use (`pending → approving` before any GitHub write).
- Limits: store name 64 B, key 600 B, metadata 2 KB.

### Rate limiting and quotas ([docs](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/))
- **Netlify code-based rules:** the Free plan allows 2 per project, with a window of at most 180 s. Over the limit returns 429. Since D7 moved login to Supabase, the two rules are:
  1. `/api/proposals/:id/approve`: **10 per 60 s**, `aggregateBy: ["ip", "domain"]`.
  2. `/api/agents/chat`: **20 per 60 s**, `aggregateBy: ["ip", "domain"]`.
- **In code** (`netlify/lib/cost.ts`, Blobs counters, UTC days):
  - 200 chats per user per day;
  - 5,000,000 tokens per user per day (checked before each turn);
  - 20 proposals per day (site-wide);
  - a site-wide daily USD budget from `AGENT_DAILY_BUDGET_USD`. Spend includes every server-side fallback attempt (`usage.iterations`) and an estimate for rounds aborted mid-stream.
- **Sign-in:** brute-force protection is Supabase Auth's own rate limiting.

## 3.6 Build and deploy flow

1. The Netlify site is linked to the GitHub repo. Production branch is `main`, publish directory is `dist`, Node 22, functions bundled with esbuild.
2. `npm run build` runs these steps in order; any failure stops the deploy, so the previous deploy stays live (D3 safety net):
   1. `agents`: `build-agents.mjs` writes `netlify/lib/_generated/`.
   2. `lint`.
   3. `typecheck`.
   4. `test` (vitest: unit and function tests).
   5. `vite:build`.
   6. `postbuild:checks`:
      - refuse test mode on Netlify;
      - write the `_headers` CSP;
      - fill the service worker version and precache list;
      - check the manifest is installable;
      - scan `dist/` for secrets.
3. Playwright e2e (`npm run e2e`) is not part of the Netlify build. Run it before merging (`npm run verify`).
4. Every push to `main` deploys to production. That includes Approve commits (D3), which are one fast-forward commit made through the Git Data API. Pull requests get Deploy Previews.
5. **Rollback:** publish a previous deploy in Netlify (instant), then `git revert` the bad commit so `main` matches.

## 3.7 Dependencies (reviewed 2026-12-01)

Runtime dependencies (all pinned exactly; lockfile committed):

| Package | Version | Where | Why |
|---|---|---|---|
| `@anthropic-ai/sdk` | 1.16.0 | functions | Streaming Messages API, tool types |
| `@netlify/blobs` | 11.1.12 | functions | State (D1) |
| `jose` | 6.2.19 | functions | JWKS verification of Supabase JWTs (no dependencies of its own) |
| `@supabase/supabase-js` | 2.120.0 | `/console/` bundle only | Sign-in (D7); about 59 KB gzip, not loaded on the Beach Day page |

Dev dependencies:
- `vite`, `vitest`, `typescript`, `@playwright/test`, `@axe-core/playwright`, `@netlify/functions` (types) and `@types/node` are pinned.
- `smol-toml` (1.9.1, pinned in wave 2) is used only by `scripts/local-demo.mjs`.
- `esbuild` (0.28.2, pinned in wave 4; build-time only, Vite 8's optional peer `^0.27 || ^0.28`) backs `build.cssMinify: "esbuild"` in `vite.config.ts`, because Vite 8's default Lightning CSS minifier collapses `backdrop-filter: none` + `-webkit-backdrop-filter: none` to the prefixed one only, which breaks the reduced-transparency and more-contrast rules on Chromium (e2e `tests/e2e/layout.spec.ts`). Revisit: drop it and return to the default when a Vite or Lightning CSS release keeps both declarations and that spec passes.

## 3.8 Decision records

| ADR | Title | Status |
|---|---|---|
| [0001](adr/0001-vanilla-typescript-and-vite.md) | Vanilla TypeScript + Vite, multi-page | Accepted (technical); project-lead ratification pending |
| [0002](adr/0002-supabase-auth-for-console.md) | Supabase Auth for the Agent Console | Accepted (D7) |
| [0003](adr/0003-bounded-streaming-chat-no-background-jobs.md) | Console chat is one bounded streaming call; background jobs deferred | Accepted (technical) |
| [0004](adr/0004-blobs-state-layout.md) | Server state in Blobs: three stores, strong consistency, compare-and-set | Accepted (technical) |
| [0005](adr/0005-console-write-scope-excludes-scoring-and-tests.md) | Console agents may not write scoring or test files | **Proposed — awaiting project lead** (enforced in code meanwhile) |

## Sources

- Netlify Functions overview: https://docs.netlify.com/build/functions/overview/
- Functions API reference: https://docs.netlify.com/build/functions/api
- Functions configuration (limits table): https://docs.netlify.com/build/functions/configuration
- Background functions: https://docs.netlify.com/build/functions/background-functions/
- Lambda compatibility (older streaming limit): https://docs.netlify.com/build/functions/lambda-compatibility/
- Environment variables and functions: https://docs.netlify.com/build/functions/environment-variables
- Custom headers (not applied to functions): https://docs.netlify.com/manage/routing/headers/
- Netlify Blobs: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Rate limiting: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
- Vite env and modes: https://vite.dev/guide/env-and-mode
- Supabase JWTs and signing keys (via `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md`): https://supabase.com/docs/guides/auth/signing-keys
