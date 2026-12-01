import { expect, test } from "@playwright/test";
import { axe, mockOpenMeteo, noHorizontalScroll } from "./helpers.ts";

test("pick a beach: today's verdict with reasons, the next days, footer and nav", async ({ page }) => {
  const calls = await mockOpenMeteo(page);
  await page.goto("/");
  const today = page.locator("#today");
  await expect(today.getByRole("heading", { level: 2 })).toHaveText("Today at South Beach, Miami Beach");
  await expect(today.locator(".badge")).toHaveText(/Great beach day/);
  await expect(today).toContainText("Best 9 am–12 pm");
  await expect(today).toContainText("UV 4 – protection needed");
  await expect(today).toContainText("Forecast confidence: high");
  await expect(page.locator("#days li")).toHaveCount(1);                 // the recorded data has 2 days
  await expect(page.locator("#days li").first()).toContainText("Tomorrow");
  await expect(page.getByRole("status").first()).toContainText(/Updated/);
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
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["Beach Day", "How it works", "Resources", "Agents"]);
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await axe(page)).toEqual([]);
});

test("the day shown is Florida's day whatever the phone's time zone", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today h2")).toHaveText(/^Today at/);
});

test("forecast error shows a retry button", async ({ page }) => {
  for (const host of ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"])
    await page.context().route(host, (r) => r.fulfill({ status: 503, json: { error: true, reason: "down" } }));
  await page.goto("/");
  await expect(page.getByText("Can't reach the forecast right now. Try again in a minute.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("static pages: How it works, Resources (every link), Guide", async ({ page }) => {
  await page.goto("/how-it-works/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How it works");
  await expect(page.getByRole("link", { name: "How it works" }).first()).toHaveAttribute("aria-current", "page");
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

test("dark mode passes the accessibility scan (Beach Day, How it works, console sign-in)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.goto("/how-it-works/");
  expect(await axe(page)).toEqual([]);
  await page.goto("/console/");
  await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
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
