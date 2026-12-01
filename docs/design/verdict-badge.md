# Verdict badge (Sable)

Replaces emoji icons (platform-drawn, Apple Color Emoji on iPhone; inconsistent glyphs) with original line icons.

- Anatomy: `[svg icon 20x20] [label]` inside `.badge[data-verdict]`. Icon `aria-hidden="true"`, `focusable="false"`, `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`, viewBox `0 0 24 24`, `width/height="1.25em"`.
- Shapes differ per verdict so the icon is not colour-dependent:
  - great: sun (circle r=4 + 8 rays)
  - good: sun with a tick-like small ray set (circle r=4 + 4 rays)
  - fair: sun partly behind cloud
  - poor: cloud
  - no-go: cloud with a bolt
- Today card: label 1.375rem (`--font-size-xl`), padding `--space-2` x `--space-4`. Day list: 0.9375rem.
- Colours: fill `--verdict-*`, text `--verdict-*-text`; never glass.
- Insufficient data (`data-verdict="insufficient"`, not a verdict): label only, no icon, no verdict colour. Transparent fill on the card surface, `--color-text-secondary` text, 1 px `--color-border` outline so it reads as a pill. Contrast: text 7.33:1 light / 8.44:1 dark on `--color-surface`; outline 4.10:1 light / 4.37:1 dark (needs 3:1).
- States: static. Forced-colors: 1px transparent border becomes visible.
- Contrast: label on fill >= 4.5:1 and fill on card >= 3:1 in light, dark (pairs unchanged from the executed example 01).
