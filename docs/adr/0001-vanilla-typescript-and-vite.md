# ADR 0001: Vanilla TypeScript + Vite, multi-page

- **Status:** Accepted (technical, in effect). Chosen by the orchestrator during the build; reviewed and accepted by `software-architect` on 2026-12-01. The framework was an open question in `docs/README.md`, not a project-lead decision, so this ADR is **not** linked from `docs/decisions.md` until the project lead ratifies it.
- **Date:** 2026-12-01
- **Serves:** D1 (static front end, no other servers)
- **Review history:** 2026-12-01 architect review: accepted with amendments (Status/Serves header, measured sizes, guard rails, revisit triggers).

## Context
- `docs/README.md` left the framework open (Preact, Svelte or vanilla).
- Bundle size matters on phones. The budget is first-view JS ≤ 150 KB gzip.
- The app has one interactive screen (the Beach Day view), four mostly static pages (`how-it-works`, `resources`, `guide`, `offline`) and the Agent Console.
- The scorer must be pure and framework-free anyway (`architecture-decisions` skill), so a framework would only serve the view layer.

## Decision
- Plain TypeScript modules and DOM APIs, built by Vite as a multi-page app: `index.html`, `how-it-works/`, `resources/`, `guide/`, `console/` and `offline.html` (see `vite.config.ts`).
- Text is rendered with `textContent` only. The lint gate `scripts/lint.mjs` forbids `innerHTML`, `outerHTML`, `insertAdjacentHTML` and `document.write` in `src/`.
- The Supabase client (`@supabase/supabase-js`, ADR 0002) is imported only by `src/console/main.ts`, so only the console page bundles it.
- Module layout:
  - `src/scoring/`: pure.
  - `src/api/`: the Open-Meteo client.
  - `src/ui/`: rendering.
  - `src/console/`: the console page.
  - `src/pages/`, `src/pwa.ts`, `src/copy.ts`: shared browser code.
  - Browser code never imports `netlify/`.

## Alternatives considered
1. **Preact (~4 KB runtime).** Gives nicer components and JSX. Cost: a runtime dependency, a JSX toolchain, and a second way to render text, which would weaken the `textContent`-only XSS rule. What breaks without it? Nothing at today's size.
2. **Svelte.** No runtime to speak of, but it adds a compiler and plugin to keep updated. Same answer.
3. **React.** Roughly 45 KB gzip before app code, which is a third of the budget for one screen. Rejected.

## Consequences
- \+ Measured on the 2026-12-01 build (`gzip -c dist/assets/*.js | wc -c`):
  - Beach Day page JS: about **7.7 KB gzip** (`main` 5.4 KB + `pwa` 2.3 KB), far under the 150 KB budget.
  - Console JS: about **59.5 KB gzip**. That is almost all `supabase-js`, and it loads only on `/console/`.
  - Static pages work without JavaScript.
- \+ No framework upgrades to track. The only front-end tooling dependency is Vite.
- − Header and footer are duplicated in each HTML file. Keep them in sync when changing navigation (an e2e check that compares the nav across pages would catch drift).
- − DOM code is more verbose. The small `el()` helper in `src/ui/day-view.ts` is the agreed pattern; don't grow it into a homemade framework.
- Revisit triggers:
  - The UI grows (compare view, settings, charts).
  - Two or more screens need shared reactive state.
  - Duplicated header and footer markup causes a real bug.
  - Reversal cost is low: the scorer, API client and copy are framework-free, so only `src/ui/` and `src/console/main.ts` would change.
