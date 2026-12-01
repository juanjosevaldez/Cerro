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
- States: static. Forced-colors: 1px transparent border becomes visible.
- Contrast: label on fill >= 4.5:1 and fill on card >= 3:1 in light, dark (pairs unchanged from the executed example 01).
