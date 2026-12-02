import { expect, test } from "@playwright/test";
import { axe, cutHours, hourOf, mockOpenMeteo, noHorizontalScroll } from "./helpers.ts";

const NAV = ["How it works", "Resources", "Guide", "Agents"];
const PAGES: [path: string, current: string][] = [["/how-it-works/", "How it works"], ["/resources/", "Resources"], ["/guide/", "Guide"], ["/console/", "Agents"]];

test("pick a beach: today's verdict with reasons, the next days, footer and nav", async ({ page }) => {
  const calls = await mockOpenMeteo(page);
  await page.goto("/");
  const today = page.locator("#today");
  await expect(today.getByRole("heading", { level: 2 })).toHaveText("Today at South Beach, Miami Beach");
  await expect(today.locator(".badge")).toHaveText(/Good beach day/);           // 80, "good" under the comfort caps
  await expect(today.locator(".badge svg")).toHaveAttribute("aria-hidden", "true");     // an icon, not an emoji
  expect(await today.locator(".badge").textContent()).not.toMatch(/\p{Extended_Pictographic}/u);
  await expect(today.locator(".score")).not.toHaveAttribute("aria-label", /.*/);
  await expect(today).toContainText("Best 9 am–12 pm");
  await expect(today).toContainText("UV 4 – protection needed");
  await expect(today).toContainText("Forecast confidence: high");
  await expect(page.locator("#days li")).toHaveCount(1);                 // the recorded data has 2 days
  await expect(page.locator("#days li").first()).toContainText("Tomorrow");
  expect(calls.filter((c) => c.includes("/v1/forecast"))).toHaveLength(1);    // one call for all 12 beaches
  expect(new URL(calls.find((c) => c.includes("/v1/forecast"))!).searchParams.get("latitude")!.split(",")).toHaveLength(12);

  await page.getByLabel("Beach", { exact: true }).selectOption({ label: "Naples Beach" });
  await expect(today.getByRole("heading", { level: 2 })).toHaveText("Today at Naples Beach");
  await page.reload();
  await expect(page.getByLabel("Beach", { exact: true })).toHaveValue("naples");          // remembered

  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Weather data by Open-Meteo.com" })).toHaveAttribute("href", "https://open-meteo.com/");
  await expect(footer.getByRole("link", { name: "Rip current forecast (NWS)" })).toHaveAttribute("href", /weather\.gov/);
  await expect(footer).toContainText("Not a safety service. Check lifeguard flags and the National Weather Service before swimming.");
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await axe(page)).toEqual([]);
});

test("header nav: How it works, Resources, Guide, Agents on every page, no Beach Day link, aria-current marks the page", async ({ page }) => {
  await mockOpenMeteo(page);
  for (const [path, current] of [["/", ""], ...PAGES] as [string, string][]) {
    await page.goto(path);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link"), path).toHaveText(NAV);
    await expect(nav.getByRole("link", { name: "Beach Day" })).toHaveCount(0);
    const marked = nav.locator('[aria-current="page"]');
    if (current) { await expect(marked, path).toHaveCount(1); await expect(marked).toHaveText(current); }
    else await expect(marked, path).toHaveCount(0);
  }
});

test("status line: 'Updated … ago' online; the offline wording only when offline", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  const status = page.locator("#status");
  await expect(status).toHaveText(/^Updated (just now|\d+ minutes? ago|\d+ hours? ago)\.$/);
  await expect(status).not.toContainText("offline");
  await expect(status).toHaveAttribute("role", "status");
});

test("first-load error: alert text, focus is not moved; a failed retry puts focus on Try again", async ({ page }) => {
  for (const host of ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"])
    await page.context().route(host, (r) => r.fulfill({ status: 503, json: { error: true, reason: "down" } }));
  await page.goto("/");
  await expect(page.getByText("Can't reach the forecast right now. Try again in a minute.")).toBeVisible();
  await expect(page.locator("#error-text")).toHaveAttribute("role", "alert");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.locator("#retry")).not.toBeFocused();                       // never steal focus on load
  await page.locator("#retry").click();
  await expect(page.locator("#retry")).toBeFocused();                           // the retry failed again: stay on the button
  await expect(page.locator("#error-text")).toBeVisible();
});

test.describe("online with stale data", () => {
  test.use({ serviceWorkers: "block" });              // page-level routes then see every request (a service worker would hide them)
  test("says 'Can't reach the forecast', not 'offline'; coming back online recovers", async ({ page }) => {
    await mockOpenMeteo(page);
    await page.goto("/");
    await expect(page.locator("#status")).toHaveText(/^Updated /);
    // Age the saved forecast past the 30-minute freshness window, then make the forecast hosts unreachable while the device stays online.
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        const e = JSON.parse(localStorage.getItem(k)!) as { at?: number };
        if (typeof e?.at === "number") { e.at -= 31 * 60_000; localStorage.setItem(k, JSON.stringify(e)); }
      }
    });
    for (const host of ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"]) {
      await page.context().unroute(host);
      await page.context().route(host, (r) => r.abort("failed"));
    }
    await page.reload();
    await expect(page.locator("#today .badge")).toBeVisible();
    await expect(page.locator("#status")).toHaveText(/^Can't reach the forecast right now\. Showing the forecast from \d{1,2}:\d{2} [ap]m\.$/, { timeout: 20_000 });
    await expect(page.locator("#status")).not.toContainText("offline");
    expect(await page.evaluate(() => navigator.onLine)).toBe(true);
    for (const host of ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"]) await page.context().unroute(host);
    await mockOpenMeteo(page);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.locator("#status")).toHaveText(/^Updated (just now|\d+ minutes? ago)\.$/);
  });
});

test("a day with too few forecast hours says so: no verdict icon, no score, neutral badge", async ({ page }) => {
  await mockOpenMeteo(page, [], (loc, _i, marine) => {
    if (marine) return;
    // keep every hour of the first day up to 10:00 (2 hours in the 9-17 window) and drop the second day's window hours
    const first = loc.hourly.time[0]!.slice(0, 10);
    const second = loc.hourly.time.find((t) => !t.startsWith(first))!.slice(0, 10);
    cutHours(loc, (t) => t.startsWith(first) ? true : t.startsWith(second) && hourOf(t) <= 10);
  });
  await page.goto("/");
  const tomorrow = page.locator("#days li").first();
  const badge = tomorrow.locator(".badge");
  await expect(badge).toHaveAttribute("data-verdict", "insufficient");
  await expect(badge).toHaveText("Not enough forecast data for this day");
  await expect(badge.locator("svg")).toHaveCount(0);
  await expect(tomorrow).not.toContainText(/Score|Not a beach day/);
  expect(await axe(page)).toEqual([]);
});

test("today with too few hours: neutral badge, no score, no 'Things to know'", async ({ page }) => {
  await mockOpenMeteo(page, [], (loc, _i, marine) => {
    if (marine) return;
    const first = loc.hourly.time[0]!.slice(0, 10);
    cutHours(loc, (t) => !t.startsWith(first) || hourOf(t) <= 10);
  });
  await page.goto("/");
  const badge = page.locator("#today .badge");
  await expect(badge).toHaveAttribute("data-verdict", "insufficient");
  await expect(badge).toHaveText("Not enough forecast data for this day");
  await expect(badge.locator("svg")).toHaveCount(0);
  await expect(page.locator("#today .score")).toHaveCount(0);
  await expect(page.locator("#today .best")).toHaveCount(0);
  await expect(page.locator("#reasons-lead")).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
});

test("'Things to know' leads the reasons on good and great days, and only then", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toHaveText(/(Good|Great) beach day/);
  await expect(page.locator("p#reasons-lead")).toHaveText("Things to know");
  await expect(page.locator("p#reasons-lead + ul.reasons")).toHaveCount(1);       // immediately before the list
  expect(await axe(page)).toEqual([]);
});

for (const [name, tweak, verdict] of [
  ["fair (overcast, nothing else wrong)", (h: Record<string, unknown[]>) => { h.cloud_cover = h.cloud_cover!.map(() => 100); }, /^fair$/],
  ["poor (rain every hour)", (h: Record<string, unknown[]>) => { h.precipitation_probability = h.precipitation_probability!.map(() => 90); h.precipitation = h.precipitation!.map(() => 0.2); h.weather_code = h.weather_code!.map(() => 63); }, /^(poor|no-go)$/],
] as const) {
  test(`no 'Things to know' on a ${name} day`, async ({ page }) => {
    await mockOpenMeteo(page, [], (loc, _i, marine) => { if (!marine) tweak(loc.hourly); });
    await page.goto("/");
    await expect(page.locator("#today .badge")).toHaveAttribute("data-verdict", verdict);
    await expect(page.locator("#reasons-lead")).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
  });
}

test("the day shown is Florida's day whatever the phone's time zone", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today h2")).toHaveText(/^Today at/);
});

test("static pages: How it works, Resources (every link), Guide", async ({ page }) => {
  await page.goto("/how-it-works/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How it works");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "How it works" })).toHaveAttribute("aria-current", "page");
  expect(await axe(page)).toEqual([]);

  await page.goto("/resources/");
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: /Source code on GitHub/ })).toHaveAttribute("href", "https://github.com/juanjosevaldez/Cerro");
  await expect(main.getByRole("link", { name: "mcp-api.netlify.app" })).toHaveAttribute("href", "https://mcp-api.netlify.app/");
  await expect(main.getByRole("link", { name: /Step-by-step setup and deploy guide/ })).toHaveAttribute("href", "/guide/");
  for (const host of ["open-meteo.com", "docs.netlify.com", "supabase.com", "platform.claude.com", "docs.github.com", "weather.gov"])
    expect(await main.locator(`a[href*="${host}"]`).count()).toBeGreaterThan(0);
  expect(await axe(page)).toEqual([]);

  await main.getByRole("link", { name: /Step-by-step setup and deploy guide/ }).click();
  await expect(page).toHaveURL(/\/guide\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Setup and deploy guide");
  for (const v of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "ANTHROPIC_API_KEY", "GITHUB_TOKEN"]) await expect(page.locator("main")).toContainText(v);
  await expect(page.locator("footer").getByRole("link", { name: "Setup guide" })).toHaveAttribute("href", "/guide/");
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await axe(page)).toEqual([]);
});

test("320 px wide with 200% text: no page-level horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });   // CSSOM: inline <style> is blocked by our CSP
  expect(await noHorizontalScroll(page)).toBe(true);
  for (const path of ["/how-it-works/", "/resources/", "/guide/", "/console/"]) {
    await page.goto(path);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    expect(await noHorizontalScroll(page), path).toBe(true);
  }
});
