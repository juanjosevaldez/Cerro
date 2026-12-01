# Apple HIG accessibility (interaction) and WCAG 2.2 AA

Sources (read 2026-12-01):
- https://developer.apple.com/design/human-interface-guidelines/accessibility
- https://www.w3.org/WAI/WCAG22/quickref/

## HIG (quoted)
- "**Support larger text sizes.** … Ideally, give people the option to enlarge text by at least 200 percent."
- "**Convey information with more than color alone.**"
- "**Describe your app's interface and content for VoiceOver.**"
- "**Offer sufficiently sized controls.**" iOS default 44×44 pt, minimum 28×28 pt.
- "**Offer alternatives to gestures.** … if you use a swipe gesture to dismiss a view, also make a button available".
- "**Be cautious with fast-moving and blinking animations.**" With Reduce Motion on, reduce "automatic and repetitive animations, including zooming, scaling, and peripheral motion".

## WCAG 2.2 criteria Wren owns (from the quick reference)
| SC | Level | Requirement |
|---|---|---|
| 1.3.1 Info and Relationships | A | structure is programmatically determinable |
| 1.4.1 Use of Color | A | colour is not the only means of conveying information |
| 1.4.10 Reflow | AA | no two-dimensional scrolling at 320 CSS px |
| 1.4.13 Content on Hover or Focus | AA | dismissible, hoverable, persistent |
| 2.1.1 Keyboard | A | all functionality by keyboard |
| 2.4.7 / 2.4.11 Focus Visible / Not Obscured | AA | focus visible and not hidden by our own content |
| 2.5.8 Target Size (Minimum) | AA | at least 24×24 CSS px |
| 3.3.1–3.3.3 Errors and labels | A/AA | identify errors, label inputs, suggest fixes |
| 4.1.3 Status Messages | AA | status messages announced without receiving focus |
