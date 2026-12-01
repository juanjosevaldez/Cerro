# Playwright: mocking APIs

Source: https://playwright.dev/docs/mock (read 2026-12-01)

Mock a request so the real API is never called:
```js
test("mocks a fruit and doesn't call api", async ({ page }) => {
  await page.route('*/**/api/v1/fruits', async route => {
    const json = [{ name: 'Strawberry', id: 21 }];
    await route.fulfill({ json });
  });
  await page.goto('https://demo.playwright.dev/api-mocking');
  await expect(page.getByText('Strawberry')).toBeVisible();
});
```
Patch a real response:
```js
await page.route('*/**/api/v1/fruits', async route => {
  const response = await route.fetch();
  const json = await response.json();
  json.push({ name: 'Loquat', id: 100 });
  await route.fulfill({ response, json });
});
```
Replay recorded traffic: `await page.routeFromHAR('./hars/fruit.har', { url: '*/**/api/v1/fruits', update: false });` ("Either use a matching response from the HAR, or abort the request if nothing matches.")

## Beach Day rules
- Route `https://api.open-meteo.com/**` and `https://marine-api.open-meteo.com/**` to the recorded fixtures in `knowledge/open-meteo-integration/examples/fixtures/`.
- Route `/api/agents/chat` to a canned SSE body; route `/api/proposals/*/approve` to a canned success. CI never calls Claude or GitHub.
