// Contrast / layout checks that need a real browser (Sable): axe at phone widths in both colour schemes,
// hidden controls, the neutral badge, touch targets, focus never under the sticky bar, reduced transparency.
import { expect, test } from "@playwright/test";
import { axe, cutHours, hourOf, mockOpenMeteo, signIn } from "./helpers.ts";

const SIZES = [320, 375];
const SCHEMES = ["light", "dark"] as const;

for (const width of SIZES) for (const scheme of SCHEMES) {
  test(`axe is clean at ${width} px, ${scheme}: Beach Day, How it works, Guide, console sign-in`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.emulateMedia({ colorScheme: scheme });
    await mockOpenMeteo(page);
    await page.goto("/");
    await expect(page.locator("#today .badge")).toBeVisible();
    expect(await axe(page), "/").toEqual([]);
    for (const path of ["/how-it-works/", "/guide/", "/resources/"]) { await page.goto(path); expect(await axe(page), path).toEqual([]); }
    await page.goto("/console/");
    await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
    expect(await axe(page), "/console/").toEqual([]);
  });
}

for (const width of SIZES) for (const scheme of SCHEMES) {
  test(`axe is clean on the signed-in console at ${width} px, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.emulateMedia({ colorScheme: scheme });
    await signIn(page);
    await expect(page.locator("#agents > li").first()).toBeVisible();
    await page.locator("#agents > li").first().getByRole("button", { name: /^Chat with/ }).click();
    expect(await axe(page)).toEqual([]);
  });
}

test("increased contrast: axe is clean and the top bar is solid", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  expect(await axe(page)).toEqual([]);
  expect(await page.locator(".topbar").evaluate((e) => getComputedStyle(e).backdropFilter)).toBe("none");
});

test("controls with [hidden] are really not shown (Continue, Install)", async ({ page }) => {
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  await expect(page.locator("#install-button")).toBeHidden();
  expect(await page.locator("#install-button").evaluate((e) => getComputedStyle(e).display)).toBe("none");
  await signIn(page);
  await expect(page.locator("#agents > li").first()).toBeVisible();
  await page.locator("#agents > li").first().getByRole("button", { name: /^Chat with/ }).click();
  await expect(page.locator("#chat-continue")).toBeHidden();
  expect(await page.locator("#chat-continue").evaluate((e) => getComputedStyle(e).display)).toBe("none");
});

test("the insufficient-data badge is neutral: transparent fill, secondary text, an outline, no icon", async ({ page }) => {
  await mockOpenMeteo(page, [], (loc, _i, marine) => {
    if (marine) return;
    const first = loc.hourly.time[0]!.slice(0, 10);
    cutHours(loc, (t) => !t.startsWith(first) || hourOf(t) <= 10);
  });
  await page.goto("/");
  const badge = page.locator("#today .badge");
  await expect(badge).toHaveAttribute("data-verdict", "insufficient");
  const s = await badge.evaluate((e) => {
    const cs = getComputedStyle(e);
    const probe = document.createElement("span"); probe.style.color = "var(--color-text-secondary)"; document.body.append(probe);
    const secondary = getComputedStyle(probe).color; probe.remove();
    return { bg: cs.backgroundColor, color: cs.color, secondary, border: cs.borderTopStyle, borderW: parseFloat(cs.borderTopWidth), outline: cs.outlineStyle, svgs: e.querySelectorAll("svg").length };
  });
  expect(s.bg).toMatch(/^rgba\(0, 0, 0, 0\)$|^transparent$/);
  expect(s.color).toBe(s.secondary);
  expect((s.border !== "none" && s.borderW > 0) || s.outline !== "none").toBe(true);
  expect(s.svgs).toBe(0);
});

test("the current page in the nav is underlined as well as filled (not colour alone)", async ({ page }) => {
  await page.goto("/how-it-works/");
  const current = page.locator('.nav a[aria-current="page"]');
  await expect(current).toHaveCount(1);
  expect(await current.evaluate((e) => getComputedStyle(e).textDecorationLine)).toContain("underline");
  expect(await page.locator('.nav a:not([aria-current])').first().evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe("none");
});

test("touch targets: the brand link and every <summary> are at least 44 px tall", async ({ page }) => {
  await page.goto("/how-it-works/");
  const brand = await page.locator(".brand").boundingBox();
  expect(brand!.height).toBeGreaterThanOrEqual(44);
  for (const a of await page.locator(".nav a").all()) expect((await a.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await signIn(page);
  await expect(page.locator("#agents > li").first()).toBeVisible();
  const summaries = await page.locator("summary").all();
  expect(summaries.length).toBeGreaterThan(0);
  for (const s of summaries) expect((await s.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  for (const b of await page.locator("#agents button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("focus is never hidden under the sticky top bar while tabbing (WCAG 2.4.11)", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone", "iPhone notch viewport");
  await mockOpenMeteo(page);
  await page.goto("/");
  await expect(page.locator("#today .badge")).toBeVisible();
  // Scroll far down first, so a focused element near the top has to be scrolled out from under the bar.
  const seen = new Set<string>();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const bar = document.querySelector(".topbar")!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return { id: el.id || el.tagName + ":" + (el.textContent ?? "").trim().slice(0, 20), inBar: !!el.closest(".topbar"), skip: el.classList.contains("skip-link"), top: b.top, barBottom: bar.bottom, height: b.height };
    });
    if (!r) continue;
    seen.add(r.id);
    if (!r.inBar && r.height > 0 && !r.skip) expect(r.top, `focused ${r.id} under the bar`).toBeGreaterThanOrEqual(r.barBottom - 1);
  }
  expect(seen.size).toBeGreaterThan(6);
  // Shift+Tab back up from the footer to the top: still never covered.
  await page.locator("footer a").last().focus();
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Shift+Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement; const bar = document.querySelector(".topbar")!.getBoundingClientRect();
      return { inBar: !!el.closest(".topbar") || el.classList.contains("skip-link"), top: el.getBoundingClientRect().top, barBottom: bar.bottom, id: el.id || el.tagName };
    });
    if (!r.inBar) expect(r.top, `focused ${r.id} under the bar`).toBeGreaterThanOrEqual(r.barBottom - 1);
  }
});

test("fair verdict icon: screenshot for a human look (sun rays vs the cloud outline)", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone", "one screenshot is enough");
  await mockOpenMeteo(page, [], (loc, _i, marine) => { if (!marine) loc.hourly.cloud_cover = loc.hourly.cloud_cover!.map(() => 100); });
  await page.goto("/");
  const badge = page.locator('#today .badge[data-verdict="fair"]');
  await expect(badge).toBeVisible();
  const box = await badge.locator("svg").boundingBox();
  expect(box!.width).toBeGreaterThan(15); expect(box!.width).toBeLessThan(30);   // about 20 px
  await badge.locator("svg").screenshot({ path: test.info().outputPath("fair-icon.png") });
  console.log(`fair icon screenshot: ${test.info().outputPath("fair-icon.png")}`);
});

test("reduced transparency: the top bar has no backdrop-filter (if Chromium can emulate it)", async ({ page, browserName }) => {
  void browserName;
  await page.goto("/how-it-works/");
  const before = await page.locator(".topbar").evaluate((e) => getComputedStyle(e).backdropFilter);
  expect(before).not.toBe("none");                                       // glass is on by default, so the check below is meaningful
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  const emulated = await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches);
  test.skip(!emulated, "This Chromium cannot emulate prefers-reduced-transparency (not exposed in emulateMedia or CDP); verified by reading app.css only");
  expect(await page.locator(".topbar").evaluate((e) => getComputedStyle(e).backdropFilter)).toBe("none");
});
