// Example 1: a mobile e2e test that never touches the real Open-Meteo API. The page requests the
// real URL; page.route fulfils it from the recorded fixture. Also proves "today" is the Florida day
// even when the phone is set to another time zone.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, devices } from "../../playwright.mjs";

const fixture = JSON.parse(readFileSync(new URL("../../open-meteo-integration/examples/fixtures/forecast-2-beaches.json", import.meta.url)));
// The page under test (inline for the example): fetches the forecast and shows the first local day + noon temp.
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><h1>Beach Day</h1><p id="out" role="status">Loading…</p><script>
  fetch("https://api.open-meteo.com/v1/forecast?latitude=25.7826,26.1224&longitude=-80.13,-80.103&timezone=America%2FNew_York")
    .then(r => r.json()).then(list => {
      const h = list[0].hourly, i = h.time.findIndex(t => t.endsWith("T12:00"));
      document.querySelector("#out").textContent = "South Beach " + h.time[i].slice(0, 10) + " noon " + Math.round(h.temperature_2m[i]) + "°F";
    });
</script></body></html>`;

const browser = await chromium.launch();
try {
  for (const [name, tz] of [["iPhone 13", "America/New_York"], ["Pixel 7", "Asia/Tokyo"]]) {
    const context = await browser.newContext({ ...devices[name], locale: "en-US", timezoneId: tz });
    const page = await context.newPage();
    const calls = [];
    await page.route("https://api.open-meteo.com/**", async (route) => {
      calls.push(route.request().url());
      await route.fulfill({ json: fixture });                    // no real network call
    });
    // Without a charset, "°" renders as "Â°": always declare UTF-8.
    await page.route("http://beach.test/", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: PAGE }));
    await page.goto("http://beach.test/");
    const out = page.getByRole("status");
    await out.filter({ hasText: "noon" }).waitFor();             // web-first wait, no sleeps
    assert.equal(await out.textContent(), "South Beach 2026-12-01 noon 80°F");   // same answer in Tokyo
    assert.equal(calls.length, 1);
    assert.match(calls[0], /timezone=America%2FNew_York/);
    await context.close();
  }
  console.log("ok: mocked Open-Meteo on iPhone 13 and Pixel 7; Florida day independent of device time zone");
} finally {
  await browser.close();
}
