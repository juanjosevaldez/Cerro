# Playwright: accessibility testing with axe

Source: https://playwright.dev/docs/accessibility-testing (read 2026-12-01)

```js
import AxeBuilder from '@axe-core/playwright';
test('should not have any automatically detectable WCAG A or AA violations', async ({ page }) => {
  await page.goto('https://your-site.com/');
  const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
  expect(accessibilityScanResults.violations).toEqual([]);
});
```
- Install: `npm install --save-dev @axe-core/playwright`.
- Automated scans catch only part of WCAG; keep the manual VoiceOver/TalkBack checklist.
- Beach Day adds the `wcag22aa` tag (target size, focus not obscured) to the list above.
- Example 02 here injects `axe-core` directly (same engine) because the test runner is not installed in this knowledge folder.

## Verified while running example 02 (axe-core 4.14.1, 2026-12-01)
- The `wcag22aa` tag works and catches `target-size` (WCAG 2.5.8).
- axe treats a `placeholder` as an accessible name, so `<input placeholder="Search">` is **not** reported by the `label` rule. Our rule still requires a visible `<label>`; check it in review.
- A colour-only status square is not detected (axe can't know it carries meaning). Keep the manual checklist.
