---
name: test-engineering
description: "How Beach Day is tested: Vitest unit and fixture tests, function tests with mocked Claude and GitHub, Playwright on phone profiles, axe accessibility checks and the rule that CI never calls paid APIs. Use when writing tests, choosing what to test, or debugging failures."
user-invocable: false
---

# Test engineering

Plan and cases: `docs/05-testing-and-accessibility.md`.

## Layers
- **Unit (Vitest):** scoring ramps, gates, best window, DST days, units; allow-list and path checks; alias→model mapping; frontmatter parsing.
- **Fixtures:** recorded Open-Meteo JSON in `tests/fixtures/`:
  - sunny day
  - storm afternoon
  - rough sea
  - missing marine data (day 9+)
  - DST transition days
- **Functions:**
  - Call the handler with `new Request(...)`.
  - Mock Anthropic (fake client) and GitHub (`msw`).
  - Cover auth failures, 429s, a stale proposal, a non-fast-forward ref, and deny-beats-allow.
- **E2E (Playwright, `--trace off` by default):**
  - Device profiles: `iPhone 15`, `Pixel 7`.
  - Pick beach → week view.
  - Offline reload shows cached data with a stale label.
  - iOS install hint appears.
  - Console: login → mocked chat → diff → mocked approve.
- **Accessibility:** `@axe-core/playwright` on every page; zero serious or critical violations.

## Lessons from running the examples
- axe treats a `placeholder` as an accessible name, so a placeholder-only field is not flagged.
- axe cannot detect meaning carried by colour alone; review for it manually.
- Mocked HTML must declare `charset=utf-8`, or "°" renders as "Â°".

## Rules
- CI never calls Claude or GitHub write APIs. Live Open-Meteo is called only by a nightly canary that checks the response shape.
- Every bug fix adds a regression test. Every scoring change updates fixtures and expected verdicts together.
- Tests are deterministic: inject `now` and the time zone; no sleeps (use condition waits).
- Unit and function tests run in the Netlify build, so a failing commit never replaces the live deploy (D3).
