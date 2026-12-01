# ADR 0003: Console chat is one bounded streaming call; background jobs deferred

- **Status:** Accepted (technical) for v1 by `software-architect`, 2026-12-01. Reversible.
- **Date:** 2026-12-01
- **Serves:** D1 (functions only for Claude and GitHub), D4 (Free plan limits)
- **Review history:** 2026-12-01 wave 2: both follow-ups done (`agent-console-engineer`), checked against `netlify/lib/chat.ts`, `cost.ts` and `github.ts` by `software-architect`.

## Context
- Netlify limits: synchronous and streaming functions stop at **60 s**; background functions run up to **15 min**, return 202, retry on error and take payloads ≤ 256 KB (`knowledge/software-architect/docs/platform-constraints.md`).
- `docs/03` and `docs/04` §4.6 planned a jobs path: `/api/jobs/start` → a `-background` function → job state in Blobs → the client polls.
- What the console actually does today:
  - Reads a few repository files (`list_files`, `read_file`) and proposes full-file changes (`propose_change`).
  - A human then approves the change.
  - No tool runs builds or tests, so a turn is a handful of short API calls.
- What breaks if we don't build jobs: a request that needs more than ~50 s of model work or more than 4 tool rounds stops early. The user then asks the agent to continue. Nothing is lost or committed by accident.

## Decision
- `/api/agents/chat` is a single streaming function (SSE) with a manual tool loop.
- It is bounded by `UPSTREAM_BUDGET_MS = 50_000` (wall clock for the whole turn) and `MAX_ROUNDS = 4` (`netlify/lib/chat.ts`).
- When the 50 s budget runs out, the client gets a `continue` event (not `error`) asking the user to continue. When the 4-round cap is hit, it gets a `notice`.
- One `AbortController` per turn fires at 50 s or when the browser disconnects. Its signal goes to every Claude round and to the GitHub calls made by tools, and each GitHub call also has its own 8 s timeout (`GITHUB_TIMEOUT_MS`).
- The conversation history lives in the browser and is re-sent each turn (≤ 20 messages × 8 KB).
- No server-side chat session state.
- No background function and no `jobs` store. `JOB_RUNNER_SECRET` stays unset until jobs exist.

## Alternatives considered
1. **Build the background job path now.** It adds the most moving parts in the system:
   - a second function plus a shared secret;
   - a `jobs` store;
   - an idempotent retry design;
   - polling UI.
   It serves a workload we don't have yet.
2. **Persist partial state server-side and send `continue`.** This is the skill's pattern. It would need a sessions store. The client-held history already covers the common case.

## Consequences
- \+ One function, no queue, nothing to retry. Easy to test (`tests/functions/console.test.ts` mocks Claude and GitHub).
- − On "continue", tool results from the earlier turn are not carried over (only text is in the client history). The agent may re-read files. That is acceptable at this size.
- ~~− The 50 s budget covers the Claude calls, but not the GitHub calls inside a tool.~~ **Done (wave 2):** tools get the turn's abort signal plus an 8 s timeout per GitHub request, so a slow GitHub call can't push the turn to the 60 s hard stop.
- ~~− Spend for a round that is aborted mid-stream is not recorded.~~ **Done (wave 2):** `abortedRoundUsage()` charges the aborted round from the `message_start` usage snapshot when there is one, otherwise from an estimate (history ÷ 3 characters per token + 25,000 input tokens; streamed characters ÷ 3 + 2,000 output tokens). It errs high. Server-side fallback attempts are billed per `usage.iterations` entry. A per-user cap of 5,000,000 tokens per UTC day sits beside the site-wide USD budget.
- − Remaining over-count: if the budget fires during a tool call, the next round starts with an already-aborted signal and is charged the no-snapshot estimate (about 27,000 tokens) although no request was made. Acceptable: it errs on the safe side, and it happens at most once per timed-out turn.
- Revisit and build the jobs path (`docs/04` §4.6) when either of these happens:
  - an agent tool needs to run builds or tests;
  - users regularly hit the 4-round or 50 s limit (watch the `notice` and `error` events in the function logs).
