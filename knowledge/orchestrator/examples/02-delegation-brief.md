# Example 2: a good delegation brief (task T6 from plan-today-screen.json)

Experts start with **no memory of this conversation** (Claude Code docs: "Each subagent starts with a fresh, isolated context window"). The brief must stand alone.

## Weak brief (don't)
> Build the Today screen like we discussed.

## Good brief (do)
> **Goal.** Build the Today screen for one beach (task T6). Done when it renders a `DayResult` (verdict, best window, 1–3 reasons, UV advice), the footer (Open-Meteo credit, NWS rip-current link, "not a safety service"), and the loading/offline/error/empty states.
>
> **Inputs from wave 1 (already merged).**
> - Scorer: `src/scoring/score.ts` exports `scoreDay()`; contract `DayResult` in `docs/01-beach-day-scoring.md` §1.5.
> - Client: `src/api/open-meteo.ts`; fixtures in `tests/fixtures/`.
> - Copy and states: `docs/design/today.md`. Tokens and spec: `src/ui/tokens.css`, `docs/design/day-card.md`.
>
> **Files you own in this wave.** `src/ui/today.ts`, `src/ui/day-card.ts` (+ their tests). Do not edit tokens or copy; request changes under Handoffs.
>
> **Constraints.** D2 (no rip-current estimate), D3 (n/a), CSP allows only the two Open-Meteo hosts; render text with `textContent`; 44 px targets; one `role="status"` region in the initial markup.
>
> **Verify.** Run the unit tests and the axe check; report the commands and results.
>
> **Review.** Wren (UX/a11y) and Sable (visual) will review next wave.
>
> **Report.** Summary, Files, Verification, Risks, Handoffs.
