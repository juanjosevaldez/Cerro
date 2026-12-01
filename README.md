# Beach Day (Cerro)

Beach Day is an installable web app (PWA). Pick a South Florida beach and see whether today and the next few days are good beach days: a 0–100 comfort score, a verdict, the reasons, the best 3-hour window and UV advice. It uses the free Open-Meteo Forecast and Marine APIs directly from the browser.

It also has an **Agents** page (the Agent Console) for project admins. It lists the 13 Claude Code agents in `.claude/agents/`, lets an admin chat with each one through a Netlify Function, and lets an agent propose code changes. A proposal is shown as a diff and is committed to `main` only when the admin clicks **Approve**; Netlify then redeploys.

> Beach Day rates comfort, not safety. It always shows the Open-Meteo credit, the NWS rip current link and the "not a safety service" note.

## Pages

| Path | What it is |
|---|---|
| `/` | Beach Day: beach picker, today's verdict with reasons, the next few days |
| `/how-it-works/` | How the score works and what the app doesn't do |
| `/resources/` | Every link the project relies on |
| `/guide/` | Step-by-step setup and deploy guide |
| `/console/` | Agents page (Supabase sign-in, `super_admin` only) |
| `/offline.html` | Shown when a page isn't available offline |

## Functions (`netlify/functions/`)

| Endpoint | Function | Notes |
|---|---|---|
| `GET /api/agents` | `agents.mts` | Agent list: name, model, personality, skills, knowledge |
| `POST /api/agents/chat` | `agents-chat.mts` | Streams the agent's answer (SSE). Tools: `list_files`, `read_file`, `propose_change`. Rate-limit rule 1: 20/60 s |
| `GET /api/proposals/:id` | `proposal.mts` | Proposal with before/after content for the diff |
| `POST /api/proposals/:id/approve` | `proposal-approve.mts` | Re-validates, then one atomic commit on `main`, fast-forward only. Rate-limit rule 2: 10/60 s |
| `POST /api/proposals/:id/reject` | `proposal-reject.mts` | Marks it rejected; nothing is written |

Every function verifies the Supabase JWT and requires `app_metadata.role === "super_admin"` (decision D7), and sets its own security headers, because Netlify doesn't apply `netlify.toml` headers to function responses.

## Environment variables

Set them in Netlify: **Project configuration → Environment variables**. Changes take effect only after a new deploy.

| Variable | Required | Secret | Used by | Value |
|---|---|---|---|---|
| `SUPABASE_URL` | Yes (for the console) | No, public | Build (console bundle, CSP) and functions | Supabase Project URL, `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes (for the console) | No, public | Build (console bundle) and functions (legacy-token check) | Supabase anon public key |
| `ANTHROPIC_API_KEY` | Yes (for chat) | **Yes** | Functions only | Claude API key |
| `GITHUB_TOKEN` | Yes (for chat tools and Approve) | **Yes** | Functions only | Fine-grained PAT: only `juanjosevaldez/Cerro`, Contents read/write, Metadata read, ≤ 90 days (D5) |
| `GITHUB_REPO` | No (default `juanjosevaldez/Cerro`) | No | Functions | `owner/name` |
| `GITHUB_BRANCH` | No (default `main`) | No | Functions | Branch Approve commits to (D3) |
| `AGENT_DAILY_BUDGET_USD` | No (default `5`) | No | Functions | Daily Claude spend cap enforced in code |
| `CONSOLE_ALLOWED_ORIGIN` | No | No | Functions | Extra allowed `Origin` (for example a custom domain) |

Never set these in Netlify: `BEACHDAY_TEST_MODE`, `ANTHROPIC_BASE_URL`, `GITHUB_API_URL`. They exist only for local tests; the build fails if `BEACHDAY_TEST_MODE` is set on Netlify, and the functions ignore the URL overrides outside test mode. No Supabase service-role key is needed. Never prefix a secret with `VITE_`.

Netlify also provides `URL` and `DEPLOY_PRIME_URL` (read-only); the functions use them as the allowed `Origin`. `SUPABASE_URL` and `SUPABASE_ANON_KEY` are inlined at build time, so after changing any variable trigger a new deploy (Deploys → Trigger deploy). The Free plan can't scope variables, so secrets are also visible to the build; no script prints the environment.

`CONSOLE_PASSWORD_HASH`, `SESSION_SECRET` and `JOB_RUNNER_SECRET` from the original design are **not used**: Supabase replaced the password gate (D7). Background jobs are not built, so `JOB_RUNNER_SECRET` is not needed yet.

## Deploy to Netlify

The full walkthrough with screenshots-free steps is at `/guide/` in the app. Short version:

1. **Supabase.** Create a project. Under Authentication → Providers keep Email on and turn on Google (client ID and secret from a Google Cloud OAuth client; add Supabase's callback URL to Google's authorized redirect URIs). Under URL Configuration set the Site URL to your Netlify URL and allow `https://<your-site>/console/` as a redirect.
2. **Admin role.** Create your user, then in the SQL Editor run:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "super_admin"}'::jsonb
   where email = 'you@example.com';
   ```
   Sign out and in again so the token carries the role.
3. **GitHub token.** Fine-grained PAT, repository `Cerro` only, Contents read/write + Metadata read, expiry ≤ 90 days.
4. **Claude API key** with a spend limit.
5. **Netlify.** Import the repo; `netlify.toml` sets build command `npm run build`, publish `dist`, functions `netlify/functions`, Node 22. Production branch `main`.
6. **Environment variables** from the table above. Mark the secret ones as secret.
7. **Deploy.** The build runs: agent manifest → lint → typecheck → unit and function tests → `vite build` → post-build gates (CSP with the Supabase host, service-worker precache list, manifest check, secret scan of `dist/`). Any failure keeps the previous deploy live.
8. **Check.** Open the site, pick a beach, add it to your home screen; open Agents, sign in, chat, approve a small docs proposal.

Rollback: Netlify → Deploys → publish the previous deploy, then `git revert` on `main`.

## Run it locally

Requires Node 22.18+ (it runs the `.mts` functions directly).

```bash
npm ci
npm run build                 # production build: agents, lint, typecheck, tests, vite, post-build gates
npm run build:local           # same, but the console points at the local Supabase mock
npm run dev:local             # http://localhost:8888 with mocked Supabase, Claude and GitHub
npx playwright test --trace off   # e2e on iPhone, Pixel and desktop layouts (starts dev:local itself)
```

`npm run dev:local` serves `dist/` with the same headers as Netlify and runs the real function handlers against local mocks (`scripts/mock-upstreams.mjs`): a Supabase Auth stand-in that signs real ES256 tokens and serves a JWKS, a scripted Claude Messages API, an in-memory GitHub repo, and Open-Meteo answers from the real responses recorded on 2026-12-01. Sign in at `/console/` with `admin@example.test` / `correct-horse-battery` (a test-only mock user). In a normal browser the Beach Day page calls the real Open-Meteo API.

Why not `netlify dev`: it needs a linked site and network access. You can use it on your own machine after `netlify link`, with the real environment variables.

## Project layout

```
index.html, how-it-works/, resources/, guide/, console/, offline.html   pages (Vite multi-page)
src/scoring/      pure scoring model (docs/01 §1.4) and the DayResult contract
src/api/          Open-Meteo client (one request per API for all beaches, 30-min cache, offline fallback)
src/ui/           Beach Day screen rendering      src/console/   Agents page
src/styles/       design tokens (Liquid Glass on navigation only) and layout
public/           manifest, icons, service worker
netlify/functions/  console endpoints            netlify/lib/   auth, allow-list, GitHub, Claude, Blobs, quotas
scripts/          build-agents, postbuild gates, lint, mocks, local server, icons
tests/unit, tests/functions (Vitest), tests/e2e (Playwright)
docs/             research, decisions (D1–D7), ADRs     knowledge/   per-agent reference notes and examples
```

## Decisions

See `docs/decisions.md`: D1 static site + functions only, D2 link to NWS (no rip-current proxy), D3 Approve commits straight to `main`, D4 Netlify Free plan, D5 fine-grained PAT, D6 agent team, D7 Supabase sign-in with `super_admin`.
