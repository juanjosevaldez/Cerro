# Playwright best practices

Source: https://playwright.dev/docs/best-practices (read 2026-12-01)

- "Automated tests should verify that the application code works for the end users, and avoid relying on implementation details" such as function names, array shapes or CSS classes.
- "Each test should be completely isolated from another test and should run independently with its own local storage, session storage, data, cookies etc."
- "Only test what you control. Don't try to test links to external sites or third party servers that you do not control." Use the network API instead:
```js
await page.route('**/api/fetch_data_third_party_dependency', route => route.fulfill({ status: 200, body: testData }));
```
- Prefer user-facing locators: `page.getByRole('button', { name: 'submit' })`.
- Use web-first assertions that wait:
```js
// 👍
await expect(page.getByText('welcome')).toBeVisible();
// 👎
expect(await page.getByText('welcome').isVisible()).toBe(true);
```
