# Beach Day — project guide for Claude

Beach Day is an installable PWA. A user picks a South Florida beach and sees whether today and the next few days are good beach days, using Open-Meteo forecast and marine data. It runs on Netlify: a static front end, plus Netlify Functions only for the Claude and GitHub calls of the **Agent Console** (Supabase sign-in, `super_admin` only, D7). There are no other servers.

- Research and specs: `docs/` (start at `docs/README.md`).
- **Decisions you must follow:** `docs/decisions.md`.
  - D2: no rip-current proxy; link to the National Weather Service.
  - D3: Approve commits straight to `main`.
  - D4: Netlify Free plan.
  - D5: fine-grained personal access token for GitHub.
  - D7: Supabase sign-in for the console; functions verify the JWT and require `app_metadata.role === "super_admin"`.
- Status: first build done (2026-12-01): Beach Day screens, static pages, PWA, Agent Console functions and UI, tests. Deploy steps and env vars: root `README.md` and `/guide/`.

## The team

Thirteen project subagents live in `.claude/agents/`. Thirty project skills live in `.claude/skills/`. Each agent preloads its skills through the `skills:` field. Roles, skills and who shares them: `docs/expert-roster.md`. Names, models and personalities: `docs/agent-brains.md`.

Each agent also has its own knowledge folder, `knowledge/<agent-name>/`:
- `docs/`: reference notes from the official documentation, each with its source link.
- `examples/`: two or three worked examples; the runnable ones have been executed.

Every agent file has a **Before you answer** section: read every file in its knowledge folder first and prefer it over memory. Run the examples with `cd knowledge && npm install && node run-examples.mjs [agent-name]`. Index: `knowledge/README.md`.

| Agent | Name | Model | Role |
|---|---|---|---|
| `orchestrator` | Marina | opus | Runs the team: plans, runs experts in parallel, routes handoffs, enforces reviews |
| `agent-builder` | Theo | sonnet | Meta agent: builds and improves the agents and skills |
| `software-architect` | Ines | opus | System design, contracts, decision records |
| `open-meteo-integration` | Milo | haiku | Open-Meteo Forecast and Marine API client |
| `pwa-mobile-engineer` | Kai | sonnet | Manifest, service worker, offline, install on iPhone and Android |
| `security-engineer` | Vera | opus | Threat model, auth, secrets, allow-lists, prompt injection, rate limits |
| `agent-console-engineer` | Rafael | opus | Console functions: Claude API chat, jobs, proposals, Approve → commit |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | Apple-inspired Liquid Glass visual design and tokens |
| `ux-designer-apple-hig` | Wren | sonnet | Flows, wording and accessibility following Apple's guidelines |
| `qa-engineer` | Petra | sonnet | Tests, quality gates, release sign-off |
| `netlify-engineer` | Dex | sonnet | Netlify config, build, environment variables, Blobs, deploys |
| `frontend-engineer` | Lena | sonnet | Implements the screens from the designs |
| `beach-conditions-analyst` | Coral | sonnet | Scoring model, thresholds, beach list, safety wording |

## How the team works

- **The orchestrator runs the experts in parallel.** It groups independent tasks into waves and starts every task in a wave at the same time (one Agent call per expert in a single message). It never puts two experts on the same file in one wave.
- **Agents hand work to each other only through the orchestrator.** Experts have no `Agent` tool, so they cannot start other agents. Each expert ends its report with a `## Handoffs` section (`to: <agent-id>`, the request, and the inputs). The orchestrator turns those into tasks in the next wave and passes the inputs along.
- **Required reviews:**
  - `security-engineer`: auth, functions, tokens, allow-lists, CSP or secrets.
  - Wren and Sable: any UI change.
  - `beach-conditions-analyst` with `qa-engineer`: scoring changes.
  - `software-architect`: structural changes.
- Work is done when the owner reports done, the reviews pass and `qa-engineer` confirms the tests.

## Running it

- Recommended: `claude --agent orchestrator`. The orchestrator becomes the main agent, and its `tools: Agent(...)` list restricts it to the 12 experts.
- From a normal session, ask Claude to "use the orchestrator agent". This also works: the orchestrator then runs as a subagent and starts experts as nested subagents. In that mode its allow-list of agent types is not enforced.
- Experts can also be used directly for small, single-area tasks (for example "use qa-engineer to add tests for the scorer").

## Rules for everyone

- Never put secrets in code, logs, prompts, Blobs, commits or docs. API keys live only in Netlify environment variables and are read only by functions.
- The app rates comfort, not safety. Always show the Open-Meteo credit, the NWS rip-current link and the "not a safety service" note.
- Experts do not commit, push or deploy unless their task says so.
- Keep `docs/expert-roster.md`, `.claude/agents/`, `.claude/skills/` and `knowledge/` in sync (owner: `agent-builder`).
