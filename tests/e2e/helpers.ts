import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
// @ts-expect-error plain JS mock server
import { openMeteoResponse } from "../../scripts/mock-upstreams.mjs";

export const MOCKS = "http://127.0.0.1:54321";

/** The page calls the real Open-Meteo hosts; we answer from the real recorded fixtures. */
export async function mockOpenMeteo(page: Page, calls: string[] = []): Promise<string[]> {
  for (const host of ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"]) {
    await page.context().route(host, async (route) => {
      const u = new URL(route.request().url());
      calls.push(u.toString());
      await route.fulfill({ json: openMeteoResponse(u.pathname, u.search), headers: { "access-control-allow-origin": "*" } });
    });
  }
  return calls;
}

export async function axe(page: Page) {
  const r = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

export async function noHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}
