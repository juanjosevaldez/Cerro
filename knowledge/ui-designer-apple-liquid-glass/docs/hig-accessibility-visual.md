# Apple HIG: Accessibility (visual design)

Source: https://developer.apple.com/design/human-interface-guidelines/accessibility (read 2026-12-01)

- Contrast: "Strive to meet color contrast minimum standards." Accessibility Inspector uses WCAG AA values:

| Text size | Weight | Minimum contrast |
|---|---|---|
| Up to 17 pt | All | 4.5:1 |
| 18 pt | All | 3:1 |
| All | Bold | 3:1 |

- "**Convey information with more than color alone.** … Offer visual indicators, like distinct shapes or icons, in addition to color."
- Control size: iOS default **44×44 pt**, minimum **28×28 pt**.
- "Ideally, give people the option to enlarge text by at least 200 percent."
- Motion: with Reduce Motion on, reduce automatic and repetitive animation: "Tightening animation springs to reduce bounce effects", "Replacing transitions in x-, y-, and z-axes with fades", "Avoiding animating into and out of blurs".

## Related WCAG 2.2 (https://www.w3.org/WAI/WCAG22/quickref/)
- 1.4.3 text contrast ≥ 4.5:1 (AA); 1.4.11 non-text contrast ≥ 3:1 for UI components and graphics; 2.5.8 target size ≥ 24×24 CSS px.
- Beach Day uses the stricter HIG 44×44 for primary controls.
