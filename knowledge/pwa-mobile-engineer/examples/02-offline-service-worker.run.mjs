// Example 2: run the real service worker in Chromium. Online first load caches the shell and data;
// offline reload still renders, labelled as stale; /api/* is never cached.
import assert from "node:assert/strict";
import { chromium, devices } from "../../playwright.mjs";
import { serve } from "./serve.mjs";

const s = await serve(new URL("./app/", import.meta.url).pathname);
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "allow" });
const page = await context.newPage();
try {
  await page.goto(s.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                           // now controlled by the SW
  assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), true);
  await page.getByText("South Beach: Great beach day").waitFor();
  assert.equal(await page.locator("#stale").isHidden(), true);

  await page.evaluate(() => fetch("/api/agents"));               // must not be stored
  const cached = await page.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(`${k} ${new URL(r.url).pathname}`);
    return out.sort();
  });
  assert.ok(cached.includes("data-v1 /data/forecast.json"));
  assert.ok(cached.includes("shell-v1 /app.js"));
  assert.ok(!cached.some((c) => c.includes("/api/")));

  await context.setOffline(true);
  await page.reload();
  await page.getByText("South Beach: Great beach day").waitFor();
  assert.equal(await page.locator("#stale").isVisible(), true);   // "Offline – showing the last forecast."
  console.log("ok: offline reload served from cache and labelled; caches =", cached.join(", "));
} finally {
  await browser.close();
  await s.close();
}
