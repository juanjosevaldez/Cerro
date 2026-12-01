import { expect, test } from "@playwright/test";
import { COPY } from "../../src/copy.ts";
import { mockOpenMeteo, signIn } from "./helpers.ts";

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

test("/api/* and /console/ are never stored in any cache", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                                  // controlled by the SW now
  await signIn(page);
  await expect(page.locator("#agents > li").first()).toBeVisible();     // /api/agents went through the SW
  await page.evaluate(() => fetch("/api/agents").catch(() => null));
  const urls = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) out.push(new URL(req.url).pathname);
    return out;
  });
  expect(urls.length).toBeGreaterThan(3);                               // the shell is cached, so the check is not vacuous
  expect(urls.filter((p) => p.startsWith("/api/") || p.startsWith("/console"))).toEqual([]);
});

test("Android: beforeinstallprompt shows our Install button, and tapping it calls prompt()", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel", "Chromium/Android only");
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await expect(page.locator("#install-button")).toBeHidden();
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
    (window as unknown as { __prompted: number }).__prompted = 0;
    e.prompt = async () => { (window as unknown as { __prompted: number }).__prompted++; };
    e.userChoice = Promise.resolve({ outcome: "dismissed" });
    window.dispatchEvent(e);
  });
  await expect(page.getByRole("button", { name: COPY["button.install"] })).toBeVisible();
  await expect(page.locator("#install-text")).toHaveText(COPY["install.android"]);
  await page.getByRole("button", { name: COPY["button.install"] }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
  await expect(page.locator("#install")).toBeHidden();
});

test("Not now hides the install card, and moves focus to the beach picker", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel", "uses the Android prompt");
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt(): Promise<void>; userChoice: Promise<unknown> };
    e.prompt = async () => undefined; e.userChoice = Promise.resolve({});
    window.dispatchEvent(e);
  });
  await page.getByRole("button", { name: COPY["button.dismiss"] }).click();
  await expect(page.locator("#install")).toBeHidden();
  await expect(page.locator("#beach")).toBeFocused();
});

test("update toast: a new service worker waits; nothing reloads until Reload is tapped", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                                   // now controlled: a new worker will wait
  await expect(page.locator("#today .badge")).toBeVisible();
  const original = await (await page.request.get("/sw.js")).text();
  await page.context().route("**/sw.js", (r) => r.fulfill({ status: 200, headers: { "content-type": "text/javascript", "cache-control": "no-store" }, body: `${original}\n// next version ${Date.now()}\n` }));
  await page.evaluate(() => { (window as unknown as { __marker: number }).__marker = 42; });
  await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg!.update(); });
  await expect(page.locator("#update-toast")).toBeVisible();
  await expect(page.locator("#update-text")).toHaveText(COPY["update.available"]);
  await expect(page.locator("#update-status")).toHaveText(COPY["update.available"]);
  await expect(page.locator("#update-reload")).toHaveText("Reload");
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);   // installed and waiting, not active
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(42);   // the page was not reloaded
  await page.locator("#update-reload").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __marker?: number }).__marker), { timeout: 15_000 }).toBeUndefined();
  await expect(page.locator("#today .badge")).toBeVisible();
});
