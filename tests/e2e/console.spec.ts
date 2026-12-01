import { expect, test, type Page } from "@playwright/test";
import { axe, MOCKS, noHorizontalScroll } from "./helpers.ts";

async function signIn(page: Page, email = "admin@example.test", password = "correct-horse-battery") {
  await page.goto("/console/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("sign-in: wrong password, Google button, and a non-admin account", async ({ page }) => {
  await page.goto("/console/");
  await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await signIn(page, "admin@example.test", "wrong-password");
  await expect(page.getByRole("alert")).toHaveText("That email and password didn't match. Check them and try again.");

  await page.route(`${MOCKS}/auth/v1/authorize**`, (r) => r.fulfill({ body: "google" }));
  const [req] = await Promise.all([page.waitForRequest(`${MOCKS}/auth/v1/authorize**`), page.getByRole("button", { name: "Continue with Google" }).click()]);
  const u = new URL(req.url());
  expect(u.searchParams.get("provider")).toBe("google");
  expect(u.searchParams.get("redirect_to")).toMatch(/\/console\/$/);

  await page.context().clearCookies();
  await page.goto("/console/");
  await page.evaluate(() => localStorage.clear());
  await signIn(page, "viewer@example.test");                             // super_admin only in user_metadata
  await expect(page.locator("#console-status")).toContainText("this account isn't a console admin");
  await expect(page.locator("#agents li")).toHaveCount(0);
});

test("agents list, chat with each model, propose, review the diff, approve -> commit on mocked GitHub", async ({ page }) => {
  await signIn(page);
  await expect(page.locator("#agents > li")).toHaveCount(13);
  const marina = page.locator("#agents > li", { hasText: "Marina · orchestrator" });
  await expect(marina).toContainText("Opus 5.5");
  await expect(marina).toContainText("harbour master");
  await expect(page.locator("#agents > li", { hasText: "Milo · open-meteo-integration" })).toContainText("Haiku 5.5");
  await marina.locator("summary").click();
  await expect(marina).toContainText("Claude Code: running subagents (for the orchestrator)");
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await axe(page)).toEqual([]);

  await marina.getByRole("button", { name: "Chat with Marina" }).click();
  await page.getByLabel("Ask Marina something…").fill("Hi, who are you?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator('#chat-log [data-role="assistant"]').last()).toHaveText("Hello from orchestrator on claude-opus-5-5. I answer with my own instructions, skills and knowledge folder.");
  await expect(page.locator("#chat-status")).toHaveText("Marina finished answering.");

  const wren = page.locator("#agents > li", { hasText: "Wren · ux-designer-apple-hig" });
  await wren.getByRole("button", { name: "Chat with Wren" }).click();
  await page.getByLabel("Ask Wren something…").fill("Please propose a small docs change");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator("#chat-log")).toContainText("Preparing a proposal…");
  const card = page.locator("#chat-log li.card");
  await expect(card).toContainText("Add a note to the docs index");
  await expect(card).toContainText("1 files changed");
  await card.getByRole("button", { name: "Review changes" }).click();

  const review = page.getByRole("dialog", { name: /Review changes/ });
  await expect(review).toBeVisible();
  await expect(review).toContainText("docs/README.md (update, +2 −0)");
  await expect(review.locator('.diff li[data-op="add"]').last()).toContainText("+ Note added by ux-designer-apple-hig through the Agent Console.");
  expect(await axe(page)).toEqual([]);
  await review.getByRole("button", { name: "Approve…" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Commit “Add a note to the docs index” to main?");
  await expect(confirm).toContainText("This deploys to the live app for everyone.");
  await confirm.getByRole("button", { name: "Commit and deploy" }).click();
  await expect(review.locator("#review-status")).toContainText(/Committed c\w{6}\. Netlify is deploying\./);
  await expect(review.getByRole("link", { name: "View commit" })).toHaveAttribute("href", /^https:\/\/github.com\/juanjosevaldez\/Cerro\/commit\//);
  await expect(review.getByRole("button", { name: "Approve…" })).toBeDisabled();

  const state = await (await page.request.get(`${MOCKS}/__mock/github/state`)).json();
  expect(state.message).toMatch(/^agent\(ux-designer-apple-hig\): Add a note to the docs index/);
  expect(state.readme).toContain("Note added by ux-designer-apple-hig");
  await review.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
});

test("cancel and reject never commit", async ({ page }) => {
  await signIn(page);
  const before = (await (await page.request.get(`${MOCKS}/__mock/github/state`)).json()).head;
  const kai = page.locator("#agents > li", { hasText: "Kai · pwa-mobile-engineer" });
  await kai.getByRole("button", { name: "Chat with Kai" }).click();
  await page.getByLabel("Ask Kai something…").fill("propose something");
  await page.getByRole("button", { name: "Send" }).click();
  await page.locator("#chat-log li.card").getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("button", { name: "Approve…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.locator("#review-status")).toHaveText("Proposal rejected. Nothing was committed.");
  expect((await (await page.request.get(`${MOCKS}/__mock/github/state`)).json()).head).toBe(before);
});
