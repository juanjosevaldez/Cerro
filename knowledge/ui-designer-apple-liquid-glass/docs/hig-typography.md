# Apple HIG: Typography

Source: https://developer.apple.com/design/human-interface-guidelines/typography (read 2026-12-01)

- "**Use font sizes that most people can read easily.**" Recommended sizes:

| Platform | Default size | Minimum size |
|---|---|---|
| iOS, iPadOS | 17 pt | 11 pt |
| macOS | 13 pt | 10 pt |

- "If you use a custom font with a thin weight, aim for larger than the recommended sizes."
- "**Adjust font weight, size, and color as needed to emphasize important information and help people visualize hierarchy.** Be sure to maintain the relative hierarchy … when people adjust text sizes."
- San Francisco (SF Pro, SF Compact, SF Mono…) is Apple's system typeface; Dynamic Type lets people choose text size.

## Beach Day (web)
- Body 17 px (1.0625 rem), never below 11 px; sizes in `rem` so browser text-size settings scale them.
- Font stack `-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif`: iPhones render SF via the system font without us bundling it.
