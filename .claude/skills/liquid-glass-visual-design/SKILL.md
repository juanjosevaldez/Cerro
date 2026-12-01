---
name: liquid-glass-visual-design
description: "Apple-inspired Liquid Glass visual language for Beach Day: translucent materials, depth, colour, typography, iconography, motion and dark mode, within accessibility limits. Use when designing or reviewing how any screen looks."
user-invocable: false
---

# Liquid Glass visual design (Apple-inspired)

**Inspired by** Apple's Liquid Glass and Human Interface Guidelines; never copy Apple assets or imply endorsement.

## Materials
- Glass layers for navigation and controls float above content: translucent fill, `backdrop-filter: blur()` and saturation, a light edge highlight, and a soft shadow for depth.
- Content (forecast data) sits on solid or near-solid surfaces; glass is for chrome, not for reading text.
- Every glass surface has an opaque fallback (`@supports not (backdrop-filter: blur(1px))` and reduced-transparency).

## Colour
- Calm ocean, sand and sky palette. Verdict colours (great, good, fair, poor, no-go) are tokens, always paired with icon and text.
- Text contrast ≥ 4.5:1 and UI graphics ≥ 3:1, measured on the **worst-case background behind the glass**.
- Full light and dark themes.

## Typography
- Use the system font stack `-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif`. Do not bundle SF Pro.
- Clear hierarchy: one large verdict, medium reasons, small metadata. Use `rem` sizes so text scales with user settings.

## Iconography
- Original line icons in SVG with consistent stroke. Do not ship SF Symbols; their licence appears limited to Apple platforms.

## Motion
- Subtle springs and fades of about 200–350 ms; no motion that carries meaning on its own.
- Everything respects `prefers-reduced-motion`.

## Deliverables
Tokens (see the `design-system-tokens` skill), component specs with states (default, pressed, focus, disabled, loading, error), and light/dark mockups at 375 px and 430 px widths.
