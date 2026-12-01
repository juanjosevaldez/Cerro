# ADR 0003: Console chat is one bounded streaming call; background jobs deferred

- **Status:** Accepted (technical) for v1 by `software-architect`, 2026-12-01. Reversible.
- **Date:** 2026-12-01
- **Serves:** D1 (functions only for Claude and GitHub), D4 (Free plan limits)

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
- When a limit is hit, the client gets a `notice` or `error` event asking the user to continue.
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
- − The 50 s budget covers the Claude calls, but not the GitHub calls inside a tool. A slow GitHub response near the end of the budget could reach the 60 s hard stop, and the stream would end without a `done` event. Follow-up: give the tool calls the same abort signal and their own timeout.
- − Spend for a round that is aborted mid-stream is not recorded, so the daily USD budget can under-count. Follow-up: record usage from partial streams, or charge a conservative estimate.
- Revisit and build the jobs path (`docs/04` §4.6) when either of these happens:
  - an agent tool needs to run builds or tests;
  - users regularly hit the 4-round or 50 s limit (watch the `notice` and `error` events in the function logs).
