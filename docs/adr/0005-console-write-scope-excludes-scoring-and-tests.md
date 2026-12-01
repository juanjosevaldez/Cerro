# ADR 0005: Console agents may not write scoring or test files

- **Status:** **Proposed — awaiting project lead.** Recommended by `security-engineer` (Vera), option (a). Already enforced in code (`netlify/lib/allowlist.ts`), because it only narrows what the console can do. If the project lead chooses (b) or (c), the deny rules are relaxed in one reviewed commit.
- **Date:** 2026-12-01
- **Serves:** D3 (Approve commits straight to `main`), D1, and the review rules in `CLAUDE.md` ("scoring changes: `beach-conditions-analyst` with `qa-engineer`").
- **Recorded by:** `software-architect`, from the security-engineer's wave-1 review.

## Context
- Under D3, one Approve click makes one commit on `main`, and Netlify deploys it to production. There is no branch, pull request or CI gate in between. The only automatic gate is `npm run build`: lint, type check and **vitest**. If that fails, the deploy stops and the previous one stays live.
- The original allow-list (`docs/04` §4.5, "initial") let console agents write `src/**` (including `src/scoring/**`) and `tests/**`.
- `CLAUDE.md` requires `beach-conditions-analyst` and `qa-engineer` review for scoring changes. One Approve click by one person can't give those reviews.
- An agent, or a prompt injection in a file it reads, could propose a scoring change **together with** an edit to the tests that would catch it. The same commit would then pass its own gate. The diff review is the only remaining control, and a test edit inside a large diff is easy to miss.

## Decision (option (a), recommended)
Console agents may not write:
- `src/scoring/**`;
- `tests/**`;
- `*.test.*` and `*.spec.*` files anywhere (`.js`, `.ts`, `.jsx`, `.tsx`, with optional `c`/`m`);
- anything under a `__tests__/` directory.

These paths go into `WRITE_DENY`, matched case-insensitively. Deny wins over allow. The check runs when a proposal is made and again at Approve. The agent preamble and the `propose_change` tool description tell the model the same rule, so it doesn't waste a proposal on them. Scoring and tests change only through a normal pull request, with the required reviews.

## Alternatives considered
> The orchestrator passed on only the chosen option and its reasons. Options (b) and (c) below were written by the architect from the original design and D3. **`security-engineer` should confirm they match her options (a)–(c).**

- **(a) Deny scoring and tests in the console (chosen).**
  - \+ The build gate stays outside the agent's reach, so a scoring change can't weaken its own tests.
  - \+ It matches the review rule in `CLAUDE.md`.
  - \+ Small change, already built and tested.
  - − Scoring tweaks and new tests can't be done from the phone. They need a pull request, which is slower.
- **(b) Allow them, but only with extra friction**, for example a second confirmation, a "scoring change" warning on the diff, or a second approver.
  - \+ Keeps the console useful for scoring work.
  - − A second approver needs a second `super_admin` and a two-person flow: new state and new UI.
  - − A warning is still one person clicking twice, so it does not give the analyst and QA review `CLAUDE.md` requires.
  - − Sending these changes to a branch or pull request instead of `main` would contradict D3, so the project lead would have to amend D3.
- **(c) Keep the original allow-list** (scoring and tests writable) and rely on the human diff review.
  - \+ No change and no lost capability.
  - − The test gate becomes editable by the same commit it guards.
  - − It contradicts the scoring review rule in `CLAUDE.md` for every console-made scoring change.

## Consequences
- \+ An Approve commit can't change the scoring model or the tests, so `npm test` in the Netlify build remains an independent check on every Approve commit.
- − Agents such as `beach-conditions-analyst` and `qa-engineer` can still read and explain scoring and tests in the console, and can describe a change, but they can't propose one there.
- **Opportunity:** because tests are now outside the console's reach, a vitest test becomes a reliable guard for anything else the console may edit. The required safety copy is the obvious case (next section).
- Reversible: relaxing it is one change to `WRITE_DENY` plus the agent preamble and tool description, through a reviewed pull request (`netlify/**` is itself denied to the console).

## Open question for the project lead (from `security-engineer`)
The console may still write `src/ui/**`, `src/styles/**` and `src/copy.ts`.
- `CLAUDE.md` requires Wren (UX, accessibility) and Sable (visual) review for **any UI change**. One Approve click can't give those reviews, the same gap as for scoring.
- `src/copy.ts` holds the copy that `CLAUDE.md` says must always show: the Open-Meteo credit (`footer.attribution`), the NWS rip-current link (`footer.ripLink`) and the "not a safety service" note (`footer.disclaimer`).
- Only the Playwright e2e test (`tests/e2e/beach-day.spec.ts`) checks that copy, and e2e is **not** part of the Netlify build. So an Approve commit that removed the disclaimer would deploy.

Options:
1. **Also deny `src/ui/**`, `src/styles/**` and `src/copy.ts`.** The console then writes only the rest of `src/` (for example `src/pages/`, `src/api/`, `src/console/`), `public/` assets and `docs/`. Strictest; it removes most of the console's UI value.
2. **Keep them writable, and add a vitest unit test** (in the build, so it can't be skipped, and under option (a) not editable by the console) that pins the required safety copy keys and their presence in the rendered footer and day view. Accept that UI review happens after the fact for console-made UI changes. *Architect's recommendation:* the cheapest control that closes the safety-copy hole; it does not close the review gap.
3. **Deny only `src/copy.ts`** and keep `src/ui/**` and `src/styles/**` writable. A middle path, but other copy (for example in `src/ui/`) is still writable.

The project lead decides between 1, 2 and 3, and whether the review rule in `CLAUDE.md` should name the console as an exception.
