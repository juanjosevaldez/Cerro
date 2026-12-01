import { expect, test } from "@playwright/test";
import { mockOpenMeteo } from "./helpers.ts";

test("manifest is installable and served with the right type", async ({ request }) => {
  const r = await request.get("/manifest.webmanifest");
  expect(r.headers()["content-type"]).toContain("application/manifest+json");
  const m = await r.json();
  expect(m.display).toBe("standalone"); expect(m.start_url).toBeTruthy();
  expect(m.icons.map((i: any) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(m.shortcuts ?? []).not.toEqual(expect.arrayContaining([expect.objectContaining({ url: expect.stringContaining("console") })]));
});

test("static pages get the CSP with the Supabase host; API responses set their own headers", async ({ request }) => {
  const page = await request.get("/");
  const csp = page.headers()["content-security-policy"];
  expect(csp).toContain("connect-src 'self' https://api.open-meteo.com https://marine-api.open-meteo.com http://127.0.0.1:54321");
  expect(csp).toContain("frame-ancestors 'none'");
  const api = await request.get("/api/agents");
  expect(api.status()).toBe(401);
  expect(api.headers()["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
  expect(api.headers()["cache-control"]).toBe("no-store");
});

test("offline: the app reopens from the service worker with the last forecast", async ({ page, context }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                                  // now controlled by the SW
  await expect(page.locator("#today .badge")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#today .badge")).toBeVisible();
  await expect(page.locator("#status")).toContainText("You're offline. Showing the forecast from");
  await page.goto("/guide/");                                           // precached page
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setup and deploy guide");
  await page.goto("/not-cached/");                                      // falls back to the offline page
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're offline");
  await context.setOffline(false);
});

test("iPhone shows the Add to Home Screen hint after the forecast", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone", "iOS only");
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#install")).toContainText("To install, tap Share, then Add to Home Screen.");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.locator("#install")).toBeHidden();
  await page.reload();
  await expect(page.locator("#today .badge")).toBeVisible();
  await expect(page.locator("#install")).toBeHidden();                 // remembered
});
