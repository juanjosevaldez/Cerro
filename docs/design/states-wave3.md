# Wave 3 states (Sable)

Source of truth for the CSS in `src/styles/app.css`. All values are tokens; contrast is computed from `tokens.css`.

## Nav current page (`.nav a[aria-current="page"]`)
- Signals: filled `--color-accent` pill, weight 700, 2 px underline (offset 0.3 em). Underline and weight survive without colour (WCAG 1.4.1); forced-colors adds a 2 px border.
- Text `--color-on-accent` on `--color-accent`: 5.93:1 light, 9.52:1 dark.
- Target: 44 px tall (`--target-min`). Phone brand row is now also 44 px; focus scroll padding is `7.5rem + env(safe-area-inset-top)` so a focused link is never under the bar.

## Insufficient-data badge
See `verdict-badge.md`.

## `#not-admin` (card, `role="alert"`)
- Anatomy: `h2` (text), message `p` (`--color-text`), one secondary Sign out button (44 px).
- `--color-danger` appears once: a 4 px inline-start rule (6.54:1 light, 7.04:1 dark on `--color-surface`; needs 3:1). Meaning is carried by the heading and message, not the rule.

## `.visually-hidden`
Clip pattern (1 px box, `clip`, `clip-path: inset(50%)`, `margin: -1px`, no `display:none`), so `role="status"` regions keep announcing. Used by `#update-status`, `#chat-status`, the score's "out of 100".

## `[hidden]`
Global `[hidden] { display: none !important; }`. Without it `.button`/`.badge` (author `display`) would override the browser's hidden rule, and `#chat-continue` and `#install-button` would show while `hidden`.

## `#chat-continue` and withdrawn-reply note
- `#chat-continue`: `.button.secondary` (outline, `--color-accent` text on card surface), 44 px, shown only after a `continue` event.
- `.msg[data-role="tool"]` (also the "reply withdrawn" note): transparent, `--color-text-secondary` text (7.33:1 light / 8.44:1 dark on surface), 3 px `--color-border` start rule so it reads as a note without colour.

## Disclosure
`summary`: padding `--space-3` top and bottom (about 48 px target).
