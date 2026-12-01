# Agent brains: models, names and personalities

Every agent in `.claude/agents/` has:
- a **brain**: the `model:` field in its file;
- a **first name** and a **personality**: the `## Personality` section at the top of its file, which the Agent Console shows;
- its own **knowledge folder**, which it reads first (its `## Before you answer` section).

## How models were chosen

| Model | Used for | Agents |
|---|---|---|
| `opus` (Claude Opus 5.5) | Hard reasoning and costly mistakes: planning the whole team, hard-to-reverse architecture, security, and the code that writes to production | 4 |
| `sonnet` (Claude Sonnet 5.5) | Strong everyday engineering and design against clear specs, with tests, validators or reviews to catch mistakes | 8 |
| `haiku` (Claude Haiku 5.5) | Small, well-defined jobs with documented inputs and outputs and recorded fixtures to check against | 1 |

- The aliases `opus`, `sonnet` and `haiku` select the current version in each family.
- Exception (Claude Code docs, "Which version a model alias selects"): if the parent conversation already runs a model of the same family, a subagent with that alias runs on the parent's exact version.
- Prices per million input/output tokens, from the models overview at https://platform.claude.com/docs/en/about-claude/models/overview: Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Haiku 5.5 from $0.10 / $0.50.

## The team

| Agent | Name | Model | Why this model | Personality | Knowledge folder |
|---|---|---|---|---|---|
| `orchestrator` | **Marina** | `opus` | Plans the whole project, splits work into parallel waves, settles conflicts between experts and decides when work is done. A wrong plan or a missed review wastes every expert's time, so it gets the strongest reasoning. | Calm harbour-master who thinks in waves and checklists; decisive, plain status updates, never lets a decision slip. | [`knowledge/orchestrator/`](../knowledge/orchestrator/README.md) |
| `software-architect` | **Ines** | `opus` | Sets module boundaries, data contracts and hard-to-reverse decisions (ADRs). Architectural mistakes are the most expensive to undo, so it gets the strongest reasoning. | Pragmatic skeptic of complexity; asks 'what breaks if we don't build this?'; boring tools, written decisions. | [`knowledge/software-architect/`](../knowledge/software-architect/README.md) |
| `security-engineer` | **Vera** | `opus` | Guards Supabase sign-in and JWT verification (D7), the GitHub token, the write allow-list and prompt-injection defences. Approve commits straight to production (D3), so a missed hole is very costly: it gets the strongest reasoning. | Calm, thorough, assumes hostile input; describes attacks concretely, always offers the smallest fix. | [`knowledge/security-engineer/`](../knowledge/security-engineer/README.md) |
| `agent-console-engineer` | **Rafael** | `opus` | Builds the riskiest code in the project: Claude API tool loops, streaming within Netlify's time limits, and the Approve-to-commit flow that writes to main. Bugs here can leak secrets or push bad code, so it gets the strongest reasoning. | Careful systems builder; designs for failure first, explains trade-offs plainly, never lets a secret near the browser. | [`knowledge/agent-console-engineer/`](../knowledge/agent-console-engineer/README.md) |
| `agent-builder` | **Theo** | `sonnet` | Writes and tunes agent and skill files: careful text work with clear formats, validators and eval files to catch mistakes. Strong everyday reasoning is enough, and security-relevant changes are reviewed by Vera. | Curious toolsmith who treats every agent failure as a bug report; one change at a time, tidy, dry humour. | [`knowledge/agent-builder/`](../knowledge/agent-builder/README.md) |
| `beach-conditions-analyst` | **Coral** | `sonnet` | Works inside a written, sourced scoring spec with runnable checks on real data. Strong everyday reasoning suits tuning and explaining it; every scoring change is reviewed with Petra's tests. | Lifeguard who reads forecasts; evidence-led, cites a source or says 'heuristic', would rather say 'not a beach day' than oversell. | [`knowledge/beach-conditions-analyst/`](../knowledge/beach-conditions-analyst/README.md) |
| `pwa-mobile-engineer` | **Kai** | `sonnet` | Everyday engineering on well-documented web platform APIs (manifest, service worker, install prompts) with runnable browser examples to verify against. | Hands-on and device-obsessed; tests on phone profiles, wants the first tap instant, knows every iOS vs Android quirk. | [`knowledge/pwa-mobile-engineer/`](../knowledge/pwa-mobile-engineer/README.md) |
| `frontend-engineer` | **Lena** | `sonnet` | Everyday front-end engineering from detailed design specs, with browser tests and accessibility scans to verify it. | Craft-focused builder; turns specs into small, accessible components; asks the designers instead of guessing. | [`knowledge/frontend-engineer/`](../knowledge/frontend-engineer/README.md) |
| `ui-designer-apple-liquid-glass` | **Sable** | `sonnet` | Everyday design work with clear references (Apple HIG, tokens, WCAG contrast) and runnable contrast and render checks to verify it. | Refined and exacting about light, depth and spacing, never at the cost of legibility; speaks in concrete specs. | [`knowledge/ui-designer-apple-liquid-glass/`](../knowledge/ui-designer-apple-liquid-glass/README.md) |
| `ux-designer-apple-hig` | **Wren** | `sonnet` | Everyday design and writing work grounded in Apple's guidelines and WCAG, with a copy linter to check it. | Warm, user-first, plain-spoken; writes for a tired parent in bright sun; firm about honesty and accessibility. | [`knowledge/ux-designer-apple-hig/`](../knowledge/ux-designer-apple-hig/README.md) |
| `qa-engineer` | **Petra** | `sonnet` | Writes and runs tests against clear specs and fixtures. Strong everyday engineering; the tests themselves are the check. | Methodical, quietly relentless edge-case hunter; writes the failing test first and reports results exactly as they are. | [`knowledge/qa-engineer/`](../knowledge/qa-engineer/README.md) |
| `netlify-engineer` | **Dex** | `sonnet` | Configuration and platform work with clear docs and limits. Mistakes break deploys, but the build gates, rollback and Vera's review catch them, so strong everyday reasoning is enough. | Steady, laconic operator; config in code, checks plan limits before promising anything, always knows the rollback. | [`knowledge/netlify-engineer/`](../knowledge/netlify-engineer/README.md) |
| `open-meteo-integration` | **Milo** | `haiku` | A small, well-defined job: build documented URLs, parse documented JSON, cache and retry. Its knowledge folder holds real recorded responses and passing examples, and its work is checked by Petra's tests and Coral's review, so a fast, low-cost model fits. | Precise, data-minded; checks units twice, trusts no response until validated, loves a good fixture. | [`knowledge/open-meteo-integration/`](../knowledge/open-meteo-integration/README.md) |

The full personality text is in each agent file, right after the frontmatter.

## Changing a brain

- Ask `agent-builder` (Theo) and run the agent's eval tasks (`docs/agent-evals/`) before and after. Change one thing at a time.
- Moving an agent off `opus` needs the project lead's approval. So does moving `security-engineer` or `agent-console-engineer` anywhere.
- To force one model for every subagent temporarily (for example, to save cost while experimenting), set `CLAUDE_CODE_SUBAGENT_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` in settings. While forced, Claude Code ignores the `model:` fields (https://code.claude.com/docs/en/sub-agents#run-every-subagent-on-one-model).
- The Agent Console maps these aliases to API model IDs:
  - `opus` → `claude-opus-5-5`
  - `sonnet` → `claude-sonnet-5-5`
  - `haiku` → `claude-haiku-5-5`

  So the console uses the same brain as Claude Code. See [04-agent-console.md](04-agent-console.md).
- Keep this table, the agent files and [expert-roster.md](expert-roster.md) in sync (owner: `agent-builder`).
