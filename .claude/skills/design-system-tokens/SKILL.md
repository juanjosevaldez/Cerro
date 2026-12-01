---
name: design-system-tokens
description: "Beach Day design tokens and component specs: CSS custom properties for colour, type, spacing, radius, elevation, glass and motion, and how designers hand them to engineers. Use when adding or changing tokens, theming, or specifying a component."
user-invocable: false
---

# Design system and tokens

- Tokens live in `src/ui/tokens.css` as CSS custom properties on `:root`, overridden under `@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`.
- Naming: `--color-{role}`, `--verdict-{great|good|fair|poor|nogo}`, `--space-{1..8}` (4 px base), `--radius-{s|m|l|pill}`, `--font-size-{xs..3xl}` in rem, `--shadow-{1..3}`, `--glass-{fill|blur|edge}`, `--motion-{fast|base|slow}`.
- Components use tokens only; no raw hex or px values in component CSS (lint rule).
- Each component spec lists: anatomy, sizes, all states, keyboard behaviour, ARIA role and name, minimum target size, and token usage.
- Every token change states which contrast pairs it affects; re-check them.
- Handoff format: a markdown spec in `docs/design/<component>.md` plus the token diff. Engineers implement; designers review the result against the spec.
