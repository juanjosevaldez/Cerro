# Example 3: component spec — Verdict badge

What good looks like for a Sable hand-off to `frontend-engineer`. Everything below maps to `tokens.css` and is checked by `01-token-contrast.run.mjs`.

## Anatomy
`[icon] [label]` in a pill. Icon is decorative (`aria-hidden="true"`); the label carries the meaning.

| Verdict | Label | Icon | Background token | Text token |
|---|---|---|---|---|
| great | Great beach day | filled sun | `--verdict-great` | `--verdict-great-text` |
| good | Good | sun | `--verdict-good` | `--verdict-good-text` |
| fair | Fair | sun behind cloud | `--verdict-fair` | `--verdict-fair-text` |
| poor | Poor | cloud | `--verdict-poor` | `--verdict-poor-text` |
| no-go | Not a beach day | storm / heat glyph | `--verdict-nogo` | `--verdict-nogo-text` |

Colour is never the only signal (HIG Color; WCAG 1.4.1): label and icon shape differ per verdict.

## Sizes
- Height ≥ 28 px (it is not a control). Padding `--space-1` × `--space-3`. Font 0.9375 rem, weight 600.
- Grows with text size up to 200%; label wraps rather than truncates.

## States
Static only (not interactive). If a parent card is a link, the card gets the 44 px target and focus ring, not the badge.

## Material
Solid fill on the content layer: **no glass** (HIG: "Don't use Liquid Glass in the content layer").

## Contrast (measured)
Label on fill ≥ 4.5:1 and fill on card ≥ 3:1 in light and dark; see the output of example 01.

## Motion
On verdict change: 200 ms cross-fade; none with reduced motion.
