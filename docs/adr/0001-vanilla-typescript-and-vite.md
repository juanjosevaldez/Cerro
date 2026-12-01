# ADR 0001: Vanilla TypeScript + Vite, multi-page

## Context
docs/README.md left the framework open (Preact, Svelte or vanilla). Bundle size matters on phones (budget: first-view JS ≤ 150 KB gzip). The app has one interactive screen, four mostly static pages and the console.

## Decision
Plain TypeScript modules and DOM APIs, built by Vite as a multi-page app (`index.html`, `how-it-works/`, `resources/`, `guide/`, `console/`, `offline.html`). Text is rendered with `textContent` only (a lint gate forbids `innerHTML`). The Supabase client is bundled only into the console page.

## Alternatives
Preact or Svelte: nicer components, but add runtime or compiler weight and a dependency to keep updated, for little gain on this small UI.

## Consequences
- Beach Day page JS is about 8 KB gzip. Static pages work without JavaScript.
- Header and footer are duplicated in each HTML file; keep them in sync when changing navigation.
- Revisit if the UI grows (compare view, settings, charts).

## Status
Accepted by the orchestrator for this build (framework was an open question, not a project-lead decision). Reversible.
