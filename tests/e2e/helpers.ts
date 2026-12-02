import { expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
// @ts-expect-error plain JS mock server
import { openMeteoResponse } from "../../scripts/mock-upstreams.mjs";

export const MOCKS = "http://127.0.0.1:54321";
const HOSTS = ["https://api.open-meteo.com/**", "https://marine-api.open-meteo.com/**"];

type OM = { hourly: Record<string, unknown[]> & { time: string[] } } & Record<string, unknown>;
export type Tweak = (loc: OM, index: number, isMarine: boolean) => void;

/** The page calls the real Open-Meteo hosts; we answer from the real recorded fixtures (optionally tweaked). */
export async function mockOpenMeteo(page: Page, calls: string[] = [], tweak?: Tweak): Promise<string[]> {
  for (const host of HOSTS) {
    await page.context().route(host, async (route) => {
      const u = new URL(route.request().url());
      calls.push(u.toString());
      const body = openMeteoResponse(u.pathname, u.search);
      if (tweak && Array.isArray(body)) body.forEach((loc: OM, i: number) => tweak(loc, i, u.hostname.startsWith("marine")));
      await route.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } });
    });
  }
  return calls;
}

/** Keep only the hourly rows for which `keep(time)` is true (every hourly array is cut in step). */
export function cutHours(loc: OM, keep: (time: string) => boolean): void {
  const idx = loc.hourly.time.map((t, i) => (keep(t) ? i : -1)).filter((i) => i >= 0);
  for (const k of Object.keys(loc.hourly)) loc.hourly[k] = idx.map((i) => (loc.hourly[k] as unknown[])[i]);
}
export const hourOf = (time: string) => Number(time.slice(11, 13));

export async function axe(page: Page) {
  const r = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

export async function noHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}

export async function signIn(page: Page, email = "admin@example.test", password = "correct-horse-battery") {
  await page.goto("/console/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export const ghState = async (page: Page) => (await page.request.get(`${MOCKS}/__mock/github/state`)).json() as Promise<{ head: string; message: string; parents: string[]; readme: string }>;

/** Sign in, ask Kai to propose a docs change (the mock Claude does), and open the review dialog. */
export async function openProposal(page: Page, prompt = "propose something") {
  await signIn(page);
  const kai = page.locator("#agents > li", { hasText: "Kai · pwa-mobile-engineer" });
  await kai.getByRole("button", { name: "Chat with Kai" }).click();
  await page.getByLabel("Ask Kai something…").fill(prompt);
  await page.getByRole("button", { name: "Send" }).click();
  await page.locator("#chat-log li.card").getByRole("button", { name: "Review changes" }).click();
  await expect(page.locator("#review")).toBeVisible();
}

/** Fulfil a route with a Server-Sent Events body. */
export function sseBody(events: [string, unknown][]): string {
  return events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
}
export const sseFulfill = (route: Route, events: [string, unknown][]) =>
  route.fulfill({ status: 200, headers: { "content-type": "text/event-stream", "cache-control": "no-store" }, body: sseBody(events) });

export function committedView(p: Record<string, unknown>) {
  return { proposal: { ...p, status: "committed", commitSha: "abc1234def5678", commitUrl: "https://github.com/juanjosevaldez/Cerro/commit/abc1234def5678" } };
}

// ---- A shared, never-committed proposal -------------------------------------------------------------------------
// The server allows 20 proposals per day (QUOTA.proposalsPerDay), and one e2e run (3 device projects) would use more.
// Tests that never let a request reach the server's approve/reject (routes answer instead) reuse one real pending proposal.
let shared: Promise<Record<string, unknown>> | null = null;
const ORIGIN = "http://localhost:8888";

async function adminToken(page: Page): Promise<string> {
  const r = await page.request.post(`${MOCKS}/auth/v1/token?grant_type=password`, { data: { email: "admin@example.test", password: "correct-horse-battery" } });
  return ((await r.json()) as { access_token: string }).access_token;
}
async function sharedProposal(page: Page): Promise<Record<string, unknown>> {
  shared ??= (async () => {
    const token = await adminToken(page);
    const r = await page.request.post(`${ORIGIN}/api/agents/chat`, {
      headers: { authorization: `Bearer ${token}`, origin: ORIGIN, "content-type": "application/json" },
      data: { agent: "pwa-mobile-engineer", messages: [{ role: "user", content: "propose a shared change" }] },
    });
    const text = await r.text();
    const m = /event: proposal\ndata: (.*)\n/.exec(text);
    if (!m) throw new Error(`no proposal in the chat stream: ${text.slice(0, 200)}`);
    return JSON.parse(m[1]!) as Record<string, unknown>;
  })();
  return shared;
}

/** Like openProposal, but the proposal card is served from the shared pending proposal (nothing new is written). */
export async function openSharedProposal(page: Page) {
  const proposal = await sharedProposal(page);
  await signIn(page);
  await page.route("**/api/agents/chat", (r) => sseFulfill(r, [["proposal", proposal], ["text", { delta: "I've proposed the change." }], ["done", { ok: true }]]));
  await page.locator("#agents > li", { hasText: "Kai · pwa-mobile-engineer" }).getByRole("button", { name: "Chat with Kai" }).click();
  await page.getByLabel("Ask Kai something…").fill("propose something");
  await page.getByRole("button", { name: "Send" }).click();
  await page.locator("#chat-log li.card").getByRole("button", { name: "Review changes" }).click();
  await expect(page.locator("#review")).toBeVisible();
}
