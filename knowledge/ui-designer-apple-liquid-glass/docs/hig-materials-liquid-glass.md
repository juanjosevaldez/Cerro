# Apple HIG: Materials and Liquid Glass

Source: Apple Human Interface Guidelines, Materials, https://developer.apple.com/design/human-interface-guidelines/materials (read 2026-12-01)

- "Liquid Glass is a dynamic material that unifies the design language across Apple platforms, allowing you to present controls and navigation without obscuring underlying content."
- "Liquid Glass forms a distinct functional layer for controls and navigation elements — like tab bars and sidebars — that floats above the content layer."
- "**Don't use Liquid Glass in the content layer.** … Instead, use standard materials for elements in the content layer, such as app backgrounds." Exception: transient controls like sliders and toggles take on glass while active.
- Variants:
  - **Regular** "blurs and adjusts the luminosity of background content to maintain legibility of text and other foreground elements." Use it "when background content might create legibility issues, or when components have a significant amount of text".
  - **Clear** "is highly translucent", for components floating over media (photos, video).
- "**Use Liquid Glass effects sparingly.** … Limit these effects to the most important functional elements in your app."
- Clear glass over bright content: "consider adding a dark dimming layer of 35% opacity."
- Appearance changes with system settings such as reduce transparency and increase contrast.

## Beach Day translation (web)
- Glass only on the tab bar, the top bar and sheets; day cards and charts sit on solid surfaces.
- Regular variant: translucent fill + `backdrop-filter: blur() saturate()`; opaque fallback with `@supports not (backdrop-filter: …)` and `@media (prefers-reduced-transparency: reduce)`.
- If we ever put clear glass over a beach photo, add the 35% dark dimming layer.
- This is Apple-**inspired** styling with our own assets.
