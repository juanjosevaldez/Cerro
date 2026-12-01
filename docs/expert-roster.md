# Expert roster: the Beach Day agent team

**Decision (fixed):** Beach Day is a PWA on Netlify, with a static front end, Netlify Functions for the Claude and GitHub calls, and no other servers.

This roster lists the expert agents needed to design, build, test and deploy Beach Day and to run its Agent Console. Each agent is a project subagent in `.claude/agents/<id>.md`, and each skill is a project skill in `.claude/skills/<folder>/SKILL.md`. Agents preload their owned and shared skills through the `skills:` field. How the team runs: [`CLAUDE.md`](../CLAUDE.md). Names, models and personalities: [`agent-brains.md`](agent-brains.md). Each agent's own reference notes and worked examples live in [`knowledge/<id>/`](../knowledge/README.md). The `id` is the agent's `name`, which is also how the Agent Console lists it.

- **Required roles:** 11, as specified.
- **Added roles:** 2 (front-end engineer, beach-conditions analyst), each with a reason. §1.2 also lists roles that were considered and not added.

---

## 1. Roles

### 1.1 Required

| # | Agent id | Role | One-line job description | Model |
|---|---|---|---|---|
| 1 | `orchestrator` | Orchestrator | Runs the team: breaks goals into tasks, assigns them to the right expert, sequences work, resolves conflicts and decides when work is done. | opus |
| 2 | `agent-builder` | Meta agent | Builds, evaluates and improves the other agents: writes their `.claude/agents` files, tunes their prompts, model and effort, and retires or splits agents that underperform. | sonnet |
| 3 | `software-architect` | Software architect | Owns the system design (static front end + Netlify Functions + Blobs), module boundaries, data contracts and architecture decision records, and reviews changes for fit. | opus |
| 4 | `open-meteo-integration` | API integration expert (Open-Meteo) | Builds the typed client for the Forecast and Marine APIs: request building, multi-beach batching, caching, error handling, unit settings, attribution and staying within the free-tier limits. | haiku |
| 5 | `pwa-mobile-engineer` | Mobile / PWA expert | Makes the app installable and fast on iPhone and Android: manifest, icons, service worker, offline caching, update flow, iOS Add-to-Home-Screen hint, safe areas, and the PWA-vs-Capacitor decision. | sonnet |
| 6 | `security-engineer` | Security expert | Threat-models the app and console and verifies the controls: Supabase sign-in and the `super_admin` check, CSRF, CSP, secrets handling, the token scoped to one repository, path allow-lists, prompt-injection defences and rate limits. | opus |
| 7 | `agent-console-engineer` | Agent-console engineer | Builds the Agent Console: the agent list from `.claude/agents`, streaming chat through the Claude API, agent tools, background jobs, and the proposal → Approve → GitHub commit → redeploy flow, all inside Netlify Functions. | opus |
| 8 | `ui-designer-apple-liquid-glass` | UI designer (persona **Sable**) | Designs the visual layer in an Apple-inspired Liquid Glass style: translucent materials, colour and verdict tokens, typography, iconography, motion and dark mode, delivered as design tokens and component specs. | sonnet |
| 9 | `ux-designer-apple-hig` | UX designer (persona **Wren**) | Designs flows, navigation, information hierarchy and copy following Apple's Human Interface Guidelines, and owns accessibility and the honest safety wording. | sonnet |
| 10 | `qa-engineer` | QA engineer | Owns test strategy and quality gates: unit, fixture, function, end-to-end and accessibility tests on mobile devices, mocks for paid APIs, regression checks and release sign-off. | sonnet |
| 11 | `netlify-engineer` | Netlify engineer | Owns the Netlify platform: build settings, `netlify.toml`, functions config and limits, environment variables, Blobs stores, rate-limit rules, headers, deploy previews, continuous deployment and rollbacks. | sonnet |

### 1.2 Added (needed for this app)

| # | Agent id | Role | One-line job description | Why it is needed | Model |
|---|---|---|---|---|---|
| 12 | `frontend-engineer` | Front-end engineer | Implements the UI from Sable's and Wren's specs: beach picker, day cards, hourly charts, console screens, state management and performance budgets. | The designers specify and the PWA expert owns the app shell, but nobody else writes the actual screens. Without this role, design specs have no implementer. | sonnet |
| 13 | `beach-conditions-analyst` | Beach-conditions / scoring analyst | Owns the beach-day scoring model: thresholds, gates, weights, confidence, the beach list and coordinates, and the comfort-vs-safety rules, backed by NWS, EPA and Florida sources. | The score is the product. Turning raw API fields into a verdict needs weather and marine knowledge plus safety judgement, which is different work from integrating the API. | sonnet |

**Considered and not added.** Each is covered by an existing role:

| Role | Covered by |
|---|---|
| Accessibility specialist | Wren (owner), with Sable, `frontend-engineer` and `qa-engineer` |
| DevOps / SRE | `netlify-engineer`. There are no servers to run. |
| Backend engineer | `agent-console-engineer` and `open-meteo-integration`. The only server code is the functions. |
| Technical writer | Every agent documents its own area; `software-architect` keeps the architecture records. |
| Product manager | You, as project lead, with `orchestrator` |
| Data engineer | Not needed: there is no database, only Blobs key/value state. |
| Native iOS / Android developer | `pwa-mobile-engineer`. Add a Capacitor specialist only if App Store presence, widgets or background alerts become requirements (see [02](02-pwa-installability.md#25-pwa-vs-native-wrapper-capacitor)). |

---

## 2. Skills and who shares them

**Key:** ● = owner (accountable, final reviewer for that skill). ○ = also uses the skill in their own work.

### 2.1 Skill catalogue

| Skill id | Skill | Folder in `.claude/skills/` | What it covers | Owner ● | Shared with ○ |
|---|---|---|---|---|---|
| S01 | Team orchestration and planning | `team-orchestration` | Breaking down tasks, ordering dependencies, hand-offs, definition of done, status reporting | `orchestrator` | `agent-builder`, `software-architect` |
| S02 | Agent authoring | `agent-authoring` | `.claude/agents` format (frontmatter, body = system prompt), `## Personality` convention, model alias choice, tool scoping | `agent-builder` | `orchestrator`, `agent-console-engineer` |
| S03 | Agent evaluation and improvement | `agent-evaluation` | Test tasks for agents, scoring their output, iterating on prompts, tracking regressions | `agent-builder` | `orchestrator`, `qa-engineer` |
| S04 | Claude API | `claude-api-console` | Messages API, streaming, tool use (`strict`, `tool_choice: auto`), adaptive thinking and effort, refusals and fallbacks, prompt caching, model IDs and pricing | `agent-console-engineer` | `agent-builder`, `security-engineer` |
| S05 | Architecture and decision records | `architecture-decisions` | Module boundaries, data contracts, trade-off analysis, ADRs, keeping "no other servers" true | `software-architect` | `orchestrator`, `netlify-engineer`, `agent-console-engineer` |
| S06 | TypeScript and modern web tooling | `typescript-web-tooling` | TypeScript, Vite, ES modules, linting, type checking | `software-architect` | `frontend-engineer`, `pwa-mobile-engineer`, `open-meteo-integration`, `agent-console-engineer`, `netlify-engineer`, `qa-engineer`, `beach-conditions-analyst` |
| S07 | Code review | `code-review-standards` | Correctness, readability, fit with the architecture, test coverage | `software-architect` | `security-engineer`, `qa-engineer`, `orchestrator` |
| S08 | Open-Meteo APIs | `open-meteo-apis` | Forecast and Marine endpoints, variables, `timezone`, units, `cell_selection=sea`, multi-coordinate calls, horizon limits (16 and 8 days), terms and attribution | `open-meteo-integration` | `beach-conditions-analyst`, `qa-engineer` |
| S09 | HTTP client resilience and caching | `http-resilience-caching` | Timeouts, retries, stale-while-revalidate, cache keys, offline fallbacks | `open-meteo-integration` | `pwa-mobile-engineer`, `frontend-engineer` |
| S10 | Weather and marine domain knowledge | `weather-marine-domain` | WMO weather codes, waves, swell and period, sea-surface temperature, UV, heat index, lightning, rip currents, South Florida climate and hurricane season | `beach-conditions-analyst` | `open-meteo-integration`, `ux-designer-apple-hig` |
| S11 | Scoring-model design | `beach-day-scoring` | Pure scoring functions, piecewise ramps, gates, weights, best-window search, confidence, user profiles | `beach-conditions-analyst` | `frontend-engineer`, `qa-engineer`, `software-architect` |
| S12 | PWA platform | `pwa-platform` | Manifest, icons (incl. maskable and apple-touch-icon), service worker lifecycle, Cache API, install UX on iOS and Android, update prompts, Web Push and its limits on iOS | `pwa-mobile-engineer` | `frontend-engineer`, `ux-designer-apple-hig`, `qa-engineer`, `netlify-engineer` |
| S13 | Mobile web engineering | `mobile-web-engineering` | Safe areas, viewport, touch input, performance on mid-range phones, storage eviction | `pwa-mobile-engineer` | `frontend-engineer`, `ui-designer-apple-liquid-glass` |
| S14 | Front-end implementation | `frontend-implementation` | Components, state, routing, rendering streamed chat, diff viewer, bundle budgets | `frontend-engineer` | `pwa-mobile-engineer`, `agent-console-engineer` |
| S15 | Visual design (Liquid Glass) | `liquid-glass-visual-design` | Translucent materials and blur, depth, colour and verdict tokens, typography (system font stack), icon style, motion, light/dark themes, contrast-safe glass | `ui-designer-apple-liquid-glass` | `frontend-engineer`, `ux-designer-apple-hig` |
| S16 | Design system and tokens | `design-system-tokens` | CSS custom properties, component specs, spacing and type scales, design-to-code handoff | `ui-designer-apple-liquid-glass` | `frontend-engineer`, `ux-designer-apple-hig` |
| S17 | Interaction design (Apple HIG) | `hig-interaction-design` | Navigation (tabs and sheets), flows, information hierarchy, empty, error and offline states, gestures, install hint | `ux-designer-apple-hig` | `ui-designer-apple-liquid-glass`, `pwa-mobile-engineer`, `frontend-engineer` |
| S18 | UX writing and safety messaging | `ux-writing-safety-copy` | Verdict reasons, "comfort not safety" wording, attribution footer, console approval copy | `ux-designer-apple-hig` | `beach-conditions-analyst`, `security-engineer` |
| S19 | Accessibility (WCAG 2.2 AA) | `accessibility-wcag` | Not relying on colour alone, contrast, reflow, target size, focus, live regions for streaming, VoiceOver and TalkBack | `ux-designer-apple-hig` | `ui-designer-apple-liquid-glass`, `frontend-engineer`, `qa-engineer` |
| S20 | Data visualisation | `data-visualization` | Hourly charts, accessible chart alternatives, glanceable day cards | `ui-designer-apple-liquid-glass` | `ux-designer-apple-hig`, `frontend-engineer` |
| S21 | Netlify platform | `netlify-platform` | `netlify.toml`, build command and publish directory, functions directory and routing, region and memory, environment variables and scopes (a deploy is needed to apply changes), headers, deploy previews, rollbacks | `netlify-engineer` | `agent-console-engineer`, `software-architect`, `security-engineer` |
| S22 | Netlify Functions runtime patterns | `netlify-functions-runtime` | Modern handler (`Request` → `Response`), 60 s sync/streaming limit, 15 min background functions and 256 KB payload, retries and idempotency, `context.waitUntil` | `agent-console-engineer` | `netlify-engineer`, `software-architect` |
| S23 | Netlify Blobs | `netlify-blobs` | Store design, strong vs eventual consistency, conditional writes (`onlyIfNew`, `onlyIfMatch`), key limits | `netlify-engineer` | `agent-console-engineer`, `security-engineer` |
| S24 | GitHub REST and Git Data API | `github-commits-api` | Contents API, trees, commits, refs (fast-forward only), conflict detection, commit messages | `agent-console-engineer` | `security-engineer`, `netlify-engineer` |
| S25 | Web application security | `web-app-security` | Supabase JWT verification and the `app_metadata.role` check (D7), CSRF and Origin checks, CSP and security headers, keeping secrets out of the browser bundle | `security-engineer` | `agent-console-engineer`, `netlify-engineer`, `frontend-engineer`, `qa-engineer` |
| S26 | LLM and agent security | `llm-agent-security` | Prompt injection, treating tool output as data, path allow-lists and deny-lists, path normalisation, human-in-the-loop approval, spend limits | `security-engineer` | `agent-console-engineer`, `agent-builder` |
| S27 | Secrets and credential management | `secrets-management` | Fine-grained token limited to one repository (Contents read/write, Metadata read), expiry and rotation, secret environment variables | `security-engineer` | `netlify-engineer`, `agent-console-engineer` |
| S28 | Rate limiting, quotas and cost control | `rate-limits-cost-control` | Netlify `rateLimit` rules (2 or 5 per project, window ≤ 180 s), Blobs counters, Claude token budgets, Open-Meteo call limits | `agent-console-engineer` | `netlify-engineer`, `security-engineer`, `open-meteo-integration`, `orchestrator` |
| S29 | Test engineering | `test-engineering` | Vitest, fixture tests, function tests with mocks (`msw`, mocked Anthropic client), Playwright on mobile device profiles, axe, never calling paid APIs in CI | `qa-engineer` | `frontend-engineer`, `pwa-mobile-engineer`, `open-meteo-integration`, `agent-console-engineer`, `beach-conditions-analyst` |
| S30 | CI/CD and release gates | `ci-cd-release-gates` | Lint, type check and test pipeline, secret scan of `dist/`, Lighthouse budgets, deploy-preview checks, release sign-off | `netlify-engineer` | `qa-engineer`, `orchestrator`, `security-engineer` |

### 2.2 Skill matrix

Column codes: **ORC** orchestrator · **MET** agent-builder · **ARC** software-architect · **OM** open-meteo-integration · **PWA** pwa-mobile-engineer · **SEC** security-engineer · **ACE** agent-console-engineer · **SAB** ui-designer-apple-liquid-glass (Sable) · **WRN** ux-designer-apple-hig (Wren) · **QA** qa-engineer · **NET** netlify-engineer · **FE** frontend-engineer · **BCA** beach-conditions-analyst

| Skill | ORC | MET | ARC | OM | PWA | SEC | ACE | SAB | WRN | QA | NET | FE | BCA |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S01 Orchestration | ● | ○ | ○ | | | | | | | | | | |
| S02 Agent authoring | ○ | ● | | | | | ○ | | | | | | |
| S03 Agent evaluation | ○ | ● | | | | | | | | ○ | | | |
| S04 Claude API | | ○ | | | | ○ | ● | | | | | | |
| S05 Architecture / ADRs | ○ | | ● | | | | ○ | | | | ○ | | |
| S06 TypeScript / tooling | | | ● | ○ | ○ | | ○ | | | ○ | ○ | ○ | ○ |
| S07 Code review | ○ | | ● | | | ○ | | | | ○ | | | |
| S08 Open-Meteo APIs | | | | ● | | | | | | ○ | | | ○ |
| S09 HTTP resilience / caching | | | | ● | ○ | | | | | | | ○ | |
| S10 Weather / marine domain | | | | ○ | | | | | ○ | | | | ● |
| S11 Scoring model | | | ○ | | | | | | | ○ | | ○ | ● |
| S12 PWA platform | | | | | ● | | | | ○ | ○ | ○ | ○ | |
| S13 Mobile web engineering | | | | | ● | | | ○ | | | | ○ | |
| S14 Front-end implementation | | | | | ○ | | ○ | | | | | ● | |
| S15 Visual design (Liquid Glass) | | | | | | | | ● | ○ | | | ○ | |
| S16 Design system / tokens | | | | | | | | ● | ○ | | | ○ | |
| S17 Interaction design (HIG) | | | | | ○ | | | ○ | ● | | | ○ | |
| S18 UX writing / safety copy | | | | | | ○ | | | ● | | | | ○ |
| S19 Accessibility | | | | | | | | ○ | ● | ○ | | ○ | |
| S20 Data visualisation | | | | | | | | ● | ○ | | | ○ | |
| S21 Netlify platform | | | ○ | | | ○ | ○ | | | | ● | | |
| S22 Functions runtime patterns | | | ○ | | | | ● | | | | ○ | | |
| S23 Netlify Blobs | | | | | | ○ | ○ | | | | ● | | |
| S24 GitHub REST / Git Data | | | | | | ○ | ● | | | | ○ | | |
| S25 Web app security | | | | | | ● | ○ | | | ○ | ○ | ○ | |
| S26 LLM / agent security | | ○ | | | | ● | ○ | | | | | | |
| S27 Secrets / credentials | | | | | | ● | ○ | | | | ○ | | |
| S28 Rate limits / cost | ○ | | | ○ | | ○ | ● | | | | ○ | | |
| S29 Test engineering | | | | ○ | ○ | | ○ | | | ● | | ○ | ○ |
| S30 CI/CD / release gates | ○ | | | | | ○ | | | | ○ | ● | | |

Every skill has exactly one owner, and every agent owns at least one skill.

### 2.3 Skills per agent

| Agent | Owns | Also uses |
|---|---|---|
| `orchestrator` | S01 | S02, S03, S05, S07, S28, S30 |
| `agent-builder` | S02, S03 | S01, S04, S26 |
| `software-architect` | S05, S06, S07 | S01, S11, S21, S22 |
| `open-meteo-integration` | S08, S09 | S06, S10, S28, S29 |
| `pwa-mobile-engineer` | S12, S13 | S06, S09, S14, S17, S29 |
| `security-engineer` | S25, S26, S27 | S04, S07, S18, S21, S23, S24, S28, S30 |
| `agent-console-engineer` | S04, S22, S24, S28 | S02, S05, S06, S14, S21, S23, S25, S26, S27, S29 |
| `ui-designer-apple-liquid-glass` (Sable) | S15, S16, S20 | S13, S17, S19 |
| `ux-designer-apple-hig` (Wren) | S17, S18, S19 | S10, S12, S15, S16, S20 |
| `qa-engineer` | S29 | S03, S06, S07, S08, S11, S12, S19, S25, S30 |
| `netlify-engineer` | S21, S23, S30 | S05, S06, S12, S22, S24, S25, S27, S28 |
| `frontend-engineer` | S14 | S06, S09, S11, S12, S13, S15, S16, S17, S19, S20, S25, S29 |
| `beach-conditions-analyst` | S10, S11 | S06, S08, S18, S29 |

---

## 3. How the team works together

| Phase | Lead | Key contributors | Output |
|---|---|---|---|
| Team setup | `agent-builder` | `orchestrator` | The 13 `.claude/agents/*.md` files, each with a `## Personality` section |
| Design | `software-architect`, Wren, Sable | `beach-conditions-analyst`, `pwa-mobile-engineer`, `security-engineer` | ADRs, flows and wireframes, design tokens, scoring spec, threat model |
| Build: app | `frontend-engineer` | `open-meteo-integration`, `beach-conditions-analyst`, `pwa-mobile-engineer` | Working PWA with offline support |
| Build: console | `agent-console-engineer` | `security-engineer`, `netlify-engineer`, `frontend-engineer` | Console with chat, proposals and Approve → commit |
| Test | `qa-engineer` | All builders | Green test suite, accessibility report, release sign-off |
| Deploy | `netlify-engineer` | `security-engineer`, `qa-engineer` | Production deploy, environment variables set, rollback plan |
| Run the console | `orchestrator` | `agent-builder`, `security-engineer` | Agents answer and propose; you approve; `agent-builder` improves agents based on results |

**Review rules**

- Any change to auth, functions, tokens or allow-lists needs a review by `security-engineer`.
- Any UI change needs reviews by Wren (UX and accessibility) and Sable (visual).
- Any change to the scoring model needs a review by `beach-conditions-analyst`, with matching tests from `qa-engineer`.
- `orchestrator` resolves conflicts between reviewers. You, the project lead, have the final say.

**Notes for Sable and Wren**

- The design is **inspired by** Apple's Liquid Glass and Human Interface Guidelines. It must not copy Apple's own assets or imply Apple endorsement.
- Fonts: use the system font stack (`-apple-system, system-ui, …`) rather than bundling SF Pro.
- Icons: draw original icons rather than shipping SF Symbols. The SF Pro and SF Symbols licences appear to limit use to Apple-platform software; check the licences before deciding.
- Translucent glass surfaces must still meet the contrast ratios in WCAG 1.4.3 (text) and 1.4.11 (UI elements).
