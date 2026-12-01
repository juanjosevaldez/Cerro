---
name: team-orchestration
description: "How the Beach Day orchestrator plans work, runs expert subagents in parallel, routes handoffs between them and decides when work is done. Use when breaking a goal into tasks, choosing which expert does what, or merging expert reports."
user-invocable: false
---

# Team orchestration

## Plan
1. Restate the goal and the definition of done in one or two sentences.
2. Break it into tasks with one owner each, using the owner column in `docs/expert-roster.md`.
3. Mark dependencies. Tasks with no unmet dependency form a **wave**.
4. Check every task against `docs/decisions.md`. Never plan work that contradicts a decision; escalate instead.

## Run waves in parallel
- Launch every task in a wave **in the same message**, one Agent call per expert. They run concurrently (up to 20 at a time).
- Never run two experts on the same file in the same wave. Split by file or serialise.
- Each delegation prompt is self-contained: goal, files, constraints, decisions that apply, expected output, and the review rules that apply.
- Experts cannot call each other. All handoffs go through you.

## Handle handoffs
- Every expert report ends with a `## Handoffs` section listing `to: <agent-id>`, the request, and the inputs.
- Turn each handoff into a task in the next wave. Pass the needed outputs along; don't make experts rediscover them.
- If two experts disagree, give each the other's position once. If they still disagree, decide using the decisions log and the architecture records, or escalate to the project lead.

## Required reviews (add as tasks)
- Auth, functions, tokens, allow-lists, CSP or secrets → `security-engineer`.
- Any UI change → `ux-designer-apple-hig` (UX, accessibility) and `ui-designer-apple-liquid-glass` (visual).
- Scoring changes → `beach-conditions-analyst`, with tests from `qa-engineer`.
- Structural changes → `software-architect`.

## Done means
- Owner says done, required reviews passed, `qa-engineer` confirms the tests pass, and docs are updated.
- Report to the project lead: what changed, what was verified (and how), what is still open, and any decision needed.
