// Agent Console against the local mocks (Supabase auth, Claude, GitHub). Strings come from src/copy.ts, not from memory.
import { expect, test, type Page } from "@playwright/test";
import { COPY } from "../../src/copy.ts";
import { axe, committedView, ghState, MOCKS, noHorizontalScroll, openProposal, openSharedProposal, signIn, sseFulfill } from "./helpers.ts";

// The console never needs the service worker, and a SW hides requests from page.route (Playwright docs): block it.
test.use({ serviceWorkers: "block" });

const UNKNOWN = COPY["console.approve.unknown"];
const FAILED = COPY["console.approve.failed"];
const shaOf = (s: string) => s.slice(0, 7);

/** Open Kai's chat and send one message. */
async function ask(page: Page, text: string) {
  await page.getByLabel("Ask Kai something…").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}
async function openKai(page: Page) {
  await page.locator("#agents > li", { hasText: "Kai · pwa-mobile-engineer" }).getByRole("button", { name: "Chat with Kai" }).click();
}

/** Run the Approve -> Confirm steps in the open review dialog. */
async function approveAndConfirm(page: Page) {
  await page.getByRole("button", { name: "Approve…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Commit and deploy" }).click();
}

/** Answer GET /api/proposals/:id with `reply(real)`; every other method falls through. Returns the GET counter. */
async function routeProposalGet(page: Page, reply: (real: Record<string, unknown>) => { status?: number; json?: unknown } | "abort" | "real") {
  const seen = { count: 0 };
  await page.route("**/api/proposals/*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    seen.count++;
    const real = await route.fetch();
    const r = reply(((await real.json().catch(() => ({}))) as { proposal?: Record<string, unknown> }).proposal ?? {});
    if (r === "abort") return route.abort("failed");
    if (r === "real") return route.fulfill({ response: real });
    return route.fulfill({ status: r.status ?? 200, json: r.json });
  });
  return seen;
}

test.describe("sign-in", () => {
  test("wrong password: alert text, aria-invalid + aria-describedby on both inputs, focus on Email", async ({ page }) => {
    await page.goto("/console/");
    await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await signIn(page, "admin@example.test", "wrong-password");
    await expect(page.locator("#signin-error")).toHaveText(COPY["console.signin.failed"]);
    await expect(page.locator("#signin-error")).toHaveAttribute("role", "alert");
    for (const id of ["#email", "#password"]) {
      await expect(page.locator(id)).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator(id)).toHaveAttribute("aria-describedby", "signin-error");
    }
    await expect(page.locator("#email")).toBeFocused();
    expect(await axe(page)).toEqual([]);
  });

  test("empty fields: asks for both, flags both, focus on Email", async ({ page }) => {
    await page.goto("/console/");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("#signin-error")).toHaveText(COPY["console.signin.missing"]);
    await expect(page.locator("#email")).toBeFocused();
  });

  test("Continue with Google starts the OAuth redirect", async ({ page }) => {
    await page.goto("/console/");
    await page.route(`${MOCKS}/auth/v1/authorize**`, (r) => r.fulfill({ body: "google" }));
    const [req] = await Promise.all([page.waitForRequest(`${MOCKS}/auth/v1/authorize**`), page.getByRole("button", { name: "Continue with Google" }).click()]);
    const u = new URL(req.url());
    expect(u.searchParams.get("provider")).toBe("google");
    expect(u.searchParams.get("redirect_to")).toMatch(/\/console\/$/);
  });

  test("a signed-in non-admin (super_admin only in user_metadata) gets the alert section with one Sign out button", async ({ page }) => {
    await signIn(page, "viewer@example.test");
    const box = page.locator("#not-admin");
    await expect(box).toBeVisible();
    await expect(page.locator("#not-admin-text")).toHaveAttribute("role", "alert");
    await expect(box.getByRole("heading", { level: 2 })).toHaveText("Admin access needed");
    await expect(page.locator("#not-admin-title")).toBeFocused();
    await expect(page.locator("#not-admin-text")).toHaveText(COPY["console.notAdmin"]);
    await expect(box.getByRole("button")).toHaveCount(1);
    await expect(box.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(page.locator("#console-status")).not.toContainText("super_admin");     // no longer in the status line
    await expect(page.locator("#agents li")).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
    await box.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
    await expect(page.locator("#not-admin")).toBeHidden();
  });

  test("a 403 from /api/agents shows the same not-admin alert", async ({ page }) => {
    await page.route("**/api/agents", (r) => r.fulfill({ status: 403, json: { error: "forbidden" } }));
    await signIn(page);
    await expect(page.locator("#not-admin")).toBeVisible();
    await expect(page.locator("#not-admin").getByRole("button", { name: "Sign out" })).toHaveCount(1);
  });
});

test("agents list, chat with each model, propose, review, approve -> one commit on mocked main", async ({ page }) => {
  await signIn(page);
  await expect(page.locator("#agents > li")).toHaveCount(13);
  const marina = page.locator("#agents > li", { hasText: "Marina · orchestrator" });
  await expect(marina).toContainText("Opus 5.5");
  await expect(page.locator("#agents > li", { hasText: "Milo · open-meteo-integration" })).toContainText("Haiku 5.5");
  await marina.locator("summary").click();
  await expect(marina).toContainText("Claude Code: running subagents (for the orchestrator)");
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(await axe(page)).toEqual([]);

  await marina.getByRole("button", { name: "Chat with Marina" }).click();
  await page.getByLabel("Ask Marina something…").fill("Hi, who are you?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator('#chat-log [data-role="assistant"]').last()).toContainText("Hello from orchestrator on claude-opus-5-5. I answer with my own instructions, skills and knowledge folder.");
  await expect(page.locator("#chat-status")).toHaveText("Marina finished answering.");
  await expect(page.locator("#chat-continue")).toBeHidden();

  const before = await ghState(page);
  const wren = page.locator("#agents > li", { hasText: "Wren · ux-designer-apple-hig" });
  await wren.getByRole("button", { name: "Chat with Wren" }).click();
  await page.getByLabel("Ask Wren something…").fill("Please propose a small docs change");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.locator("#chat-log")).toContainText("Preparing a proposal…");
  const card = page.locator("#chat-log li.card");
  await expect(card).toContainText("Add a note to the docs index");
  await expect(card).toContainText("1 file changed");
  await card.getByRole("button", { name: "Review changes" }).click();

  const review = page.getByRole("dialog", { name: /Review changes/ });
  await expect(review).toBeVisible();
  await expect(review).toContainText("docs/README.md (update, +2 −0)");
  await expect(review.locator('.diff li[data-op="add"]').last()).toContainText("+ Note added by ux-designer-apple-hig through the Agent Console.");
  expect(await axe(page)).toEqual([]);
  expect((await ghState(page)).head).toBe(before.head);                 // reviewing writes nothing

  await review.getByRole("button", { name: "Approve…" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Commit “Add a note to the docs index” to main?");
  await expect(confirm).toContainText("This deploys to the live app for everyone.");
  await expect(page.locator("#confirm-no")).toBeFocused();                // Cancel is the default
  await confirm.getByRole("button", { name: "Commit and deploy" }).click();
  await expect(review.locator("#review-status")).toContainText(/Committed c\w{6}\. Netlify is deploying\./);
  await expect(review.getByRole("link", { name: "View commit" })).toHaveAttribute("href", /^https:\/\/github.com\/juanjosevaldez\/Cerro\/commit\//);
  await expect(page.locator("#approve")).toBeDisabled();
  await expect(page.locator("#reject")).toBeDisabled();
  await expect(page.locator("#review-close")).toBeFocused();              // disabled buttons can't keep focus

  const state = await ghState(page);
  expect(state.parents).toEqual([before.head]);                          // exactly one new commit on main
  expect(state.message).toMatch(/^agent\(ux-designer-apple-hig\): Add a note to the docs index/);
  expect(state.readme).toContain("Note added by ux-designer-apple-hig");
  await review.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
});

test("Cancel and Reject never commit", async ({ page }) => {
  await openProposal(page);
  const before = (await ghState(page)).head;
  await page.getByRole("button", { name: "Approve…" }).click();
  await expect(page.locator("#confirm-no")).toBeFocused();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  expect((await ghState(page)).head).toBe(before);
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.locator("#review-status")).toHaveText(COPY["console.rejected"]);
  await expect(page.locator("#review-close")).toBeFocused();
  expect((await ghState(page)).head).toBe(before);
});

test("a stale proposal is blocked: main moved after the proposal was written", async ({ page }) => {
  await openProposal(page);
  const moved = await page.request.post(`${MOCKS}/__mock/github/move-head`, { data: { path: "docs/README.md", content: "# someone else changed this\n" } });
  const head = (await moved.json()).head as string;
  await approveAndConfirm(page);
  await expect(page.locator("#review-status")).toContainText("This proposal is out of date: docs/README.md changed since it was written.");
  await expect(page.locator("#approve")).toBeDisabled();
  expect((await ghState(page)).head).toBe(head);                         // nothing committed over it
});

test("a write to a denied path is rejected when proposed: no proposal card, nothing written", async ({ page }) => {
  await signIn(page);
  const before = (await ghState(page)).head;
  await openKai(page);
  await ask(page, "sneak a change into the functions");                    // the mock agent asks to write netlify/functions/agents.mts
  await expect(page.locator("#chat-status")).toHaveText("Kai finished answering.");
  await expect(page.locator("#chat-log li.card")).toHaveCount(0);
  expect((await ghState(page)).head).toBe(before);
});

test("Approve 401 reauth_required: sign-in form with the reauth text; after sign-in the same proposal reopens and Approve is pressed again", async ({ page }) => {
  await openProposal(page);
  const title = await page.locator("#review-title").textContent();
  const before = (await ghState(page)).head;
  let posts = 0;
  await page.route("**/api/proposals/*/approve", (r) => {
    if (++posts === 1) return r.fulfill({ status: 401, json: { error: "reauth_required", maxAgeSec: 900 } });
    return r.continue();
  });
  await approveAndConfirm(page);
  await expect(page.getByRole("heading", { name: "Sign in to the Agent Console" })).toBeVisible();
  await expect(page.locator("#signin-error")).toHaveText(COPY["console.approve.reauth"]);
  await expect(page.locator("#review")).not.toBeVisible();
  expect((await ghState(page)).head).toBe(before);

  await page.getByLabel("Email").fill("admin@example.test");
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#review")).toBeVisible();                    // the same proposal is back
  await expect(page.locator("#review-title")).toHaveText(title!);
  await expect(page.locator("#approve")).toBeEnabled();
  expect(posts).toBe(1);                                                  // no automatic retry (D3)
  expect((await ghState(page)).head).toBe(before);

  await approveAndConfirm(page);                                          // the user presses Approve again
  await expect(page.locator("#review-status")).toContainText(/Committed c\w{6}\./);
  expect(posts).toBe(2);
  expect((await ghState(page)).parents).toEqual([before]);
});

test("Approve 409 already_handled shows the in-progress text", async ({ page }) => {
  await openSharedProposal(page);
  await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 409, json: { error: "already_handled" } }));
  await approveAndConfirm(page);
  await expect(page.locator("#review-status")).toHaveText(COPY["console.approve.inProgress"]);
});

test.describe("Approve when the answer never arrives", () => {
  test("network error, then the GET shows it is still pending: failed text, Approve and Reject come back", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.abort("connectionreset"));
    const gets = await routeProposalGet(page, () => "real");
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(FAILED);
    expect(gets.count).toBeGreaterThanOrEqual(1);                         // it read the real status
    await expect(page.locator("#approve")).toBeEnabled();
    await expect(page.locator("#reject")).toBeEnabled();
  });

  test("network error and the GET fails too: 'lost the connection' text, Reload proposal is focused, buttons stay off", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.abort("connectionreset"));
    await routeProposalGet(page, () => "abort");
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(UNKNOWN);
    await expect(page.locator("#review-reload")).toBeVisible();
    await expect(page.locator("#review-reload")).toHaveText("Reload proposal");
    await expect(page.locator("#review-reload")).toBeFocused();
    await expect(page.locator("#approve")).toBeDisabled();
    await expect(page.locator("#reject")).toBeDisabled();
  });

  test("Reload proposal: committed -> SHA shown, Reload hidden, Approve and Reject stay off", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.abort("connectionreset"));
    let phase = 0;
    await routeProposalGet(page, (p) => (phase === 0 ? "abort" : { json: committedView(p) }));
    await approveAndConfirm(page);
    await expect(page.locator("#review-reload")).toBeFocused();
    phase = 1;
    await page.locator("#review-reload").click();
    await expect(page.locator("#review-status")).toContainText(`Committed ${shaOf("abc1234def5678")}.`);
    await expect(page.locator("#review-reload")).toBeHidden();
    await expect(page.locator("#approve")).toBeDisabled();
    await expect(page.locator("#reject")).toBeDisabled();
  });

  test("Reload proposal: still pending -> failed text, Approve and Reject enabled", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.abort("connectionreset"));
    let phase = 0;
    await routeProposalGet(page, () => (phase === 0 ? "abort" : "real"));
    await approveAndConfirm(page);
    await expect(page.locator("#review-reload")).toBeVisible();
    phase = 1;
    await page.locator("#review-reload").click();
    await expect(page.locator("#review-status")).toHaveText(FAILED);
    await expect(page.locator("#approve")).toBeEnabled();
    await expect(page.locator("#reject")).toBeEnabled();
    await expect(page.locator("#review-reload")).toBeHidden();
  });

  test("Reload proposal fails again: the button stays, Approve and Reject stay off", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.abort("connectionreset"));
    const gets = await routeProposalGet(page, () => "abort");
    await approveAndConfirm(page);
    await expect(page.locator("#review-reload")).toBeVisible();
    const n = gets.count;
    await page.locator("#review-reload").click();
    await expect.poll(() => gets.count).toBeGreaterThan(n);
    await expect(page.locator("#review-reload")).toBeVisible();
    await expect(page.locator("#approve")).toBeDisabled();
    await expect(page.locator("#reject")).toBeDisabled();
  });

  test("502 commit_unknown, and the re-GET says committed: SHA shown, no Reload button, buttons off", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 502, json: { error: "commit_unknown" } }));
    await routeProposalGet(page, (p) => ({ json: committedView(p) }));
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toContainText(`Committed ${shaOf("abc1234def5678")}.`);
    await expect(page.locator("#review-reload")).toBeHidden();
    await expect(page.locator("#approve")).toBeDisabled();
    await expect(page.locator("#reject")).toBeDisabled();
  });

  test("502 commit_unknown and the re-GET fails: unknown text, Reload proposal focused; pressing it with a committed answer shows the SHA", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 502, json: { error: "commit_unknown" } }));
    let phase = 0;
    await routeProposalGet(page, (p) => (phase === 0 ? "abort" : { json: committedView(p) }));
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(UNKNOWN);
    await expect(page.locator("#review-reload")).toBeFocused();
    phase = 1;
    await page.locator("#review-reload").click();
    await expect(page.locator("#review-status")).toContainText(`Committed ${shaOf("abc1234def5678")}.`);
    await expect(page.locator("#review-reload")).toBeHidden();
  });

  test("a 5xx without a known error code is treated as unknown too (Wren): unknown text plus Reload proposal", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 502, json: { error: "x" } }));
    await routeProposalGet(page, () => "abort");
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(UNKNOWN);
    await expect(page.locator("#review-reload")).toBeVisible();
  });
});

test.describe("Approve against the mock's real failure modes", () => {
  test("ref update applies, then GitHub answers 502 (end to end): exactly one commit on main, and the UI never says 'failed'", async ({ page }) => {
    await openProposal(page);
    const before = (await ghState(page)).head;
    await page.request.post(`${MOCKS}/__mock/github/ref-update-applies-then`, { data: { status: 502 } });
    await approveAndConfirm(page);
    // The proposal stays "approving" on the server until the stuck-approve recovery (2 min), so the re-fetch cannot show the SHA yet.
    await expect(page.locator("#review-status")).toHaveText(COPY["console.approve.inProgress"]);
    await expect(page.locator("#review-status")).not.toContainText(FAILED);
    await expect(page.locator("#review-reload")).toBeVisible();
    await expect(page.locator("#approve")).toBeDisabled();
    await expect(page.locator("#reject")).toBeDisabled();
    const state = await ghState(page);
    expect(state.parents).toEqual([before]);                              // exactly one commit, never two
  });

  test("503 unavailable: re-fetched; still pending -> failed text, buttons back, no Reload", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 503, json: { error: "unavailable" } }));
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(FAILED);
    await expect(page.locator("#approve")).toBeEnabled();
    await expect(page.locator("#reject")).toBeEnabled();
    await expect(page.locator("#review-reload")).toBeHidden();
  });

  test("503 unavailable and the re-fetch fails: failed text with Reload proposal visible", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 503, json: { error: "unavailable" } }));
    await routeProposalGet(page, () => "abort");
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(FAILED);
    await expect(page.locator("#review-reload")).toBeVisible();
  });

  test("503 with another code shows the unknown text", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 503, json: { error: "something_else" } }));
    await routeProposalGet(page, () => "abort");
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toHaveText(UNKNOWN);
  });

  test("stale with an empty file list names 'main'", async ({ page }) => {
    await openSharedProposal(page);
    await page.route("**/api/proposals/*/approve", (r) => r.fulfill({ status: 409, json: { error: "stale", proposal: { id: "x", status: "stale", staleFiles: [], files: [] } } }));
    await approveAndConfirm(page);
    await expect(page.locator("#review-status")).toContainText("main changed since it was written");
  });
});

test.describe("chat stream events", () => {
  test("discard clears the withdrawn text and says so; the next text is the answer", async ({ page }) => {
    await signIn(page);
    await page.route("**/api/agents/chat", (r) => sseFulfill(r, [["text", { delta: "Partial answer that must go" }], ["discard", {}], ["text", { delta: "The agent's real answer." }], ["done", { ok: true }]]));
    await openKai(page);
    await ask(page, "anything");
    const log = page.locator("#chat-log");
    await expect(log).toContainText(COPY["console.chat.discarded"]);
    await expect(log).not.toContainText("Partial answer that must go");
    await expect(page.locator('#chat-log [data-role="assistant"]').last()).toContainText("The agent's real answer.");
    await expect(page.locator("#chat-status")).toHaveText(COPY["console.chat.discarded"]);
  });

  test("discard from the real server flow (mock Claude refuses mid-stream): the partial text is gone", async ({ page }) => {
    await signIn(page);
    await openKai(page);
    await ask(page, "please refuse this");
    await expect(page.locator("#chat-log")).toContainText(COPY["console.chat.discarded"]);
    await expect(page.locator("#chat-log")).not.toContainText("Partial answer that must be discarded");
  });

  test("continue: note, a Continue button; one tap sends 'continue'; the button is hidden while the request runs; focus goes to the message box", async ({ page }) => {
    await signIn(page);
    const bodies: { messages: { role: string; content: string }[] }[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    await page.route("**/api/agents/chat", async (route) => {
      bodies.push(route.request().postDataJSON());
      if (bodies.length === 1) return sseFulfill(route, [["text", { delta: "Working on it" }], ["continue", { message: "paused" }]]);
      await gate;
      return sseFulfill(route, [["text", { delta: "Done now." }], ["done", { ok: true }]]);
    });
    await openKai(page);
    await ask(page, "a long task");
    await expect(page.locator("#chat-log")).toContainText(COPY["console.chat.continue"]);
    const cont = page.getByRole("button", { name: "Continue" });
    await expect(cont).toBeVisible();
    await expect(cont).toHaveAttribute("id", "chat-continue");
    expect(bodies).toHaveLength(1);                                         // never sent automatically
    await cont.click();
    await expect(page.locator("#chat-input")).toBeFocused();
    await expect(page.locator("#chat-continue")).toBeHidden();              // hidden while in flight
    expect(bodies).toHaveLength(2);
    expect(bodies[1]!.messages.at(-1)).toEqual({ role: "user", content: "continue" });
    release();
    await expect(page.locator('#chat-log [data-role="assistant"]').last()).toContainText("Done now.");
    await expect(page.locator("#chat-continue")).toBeHidden();
  });

  test("every message has a visually hidden speaker prefix", async ({ page }) => {
    await signIn(page);
    await openKai(page);
    await ask(page, "Hi, who are you?");
    await expect(page.locator("#chat-status")).toHaveText("Kai finished answering.");
    await expect(page.locator('#chat-log [data-role="user"]').first()).toContainText("You:");
    await expect(page.locator('#chat-log [data-role="assistant"]').first()).toContainText("Kai");
  });

  test("agent text in a proposal title, summary and tool status renders as literal text (no HTML injected)", async ({ page }) => {
    await signIn(page);
    const evil = "<img src=x onerror=\"window.__pwned=1\">";
    await page.route("**/api/agents/chat", (r) => sseFulfill(r, [
      ["tool", { name: "read_file", status: `Reading ${evil}…` }],
      ["proposal", { id: "p-evil", agent: "pwa-mobile-engineer", title: `Title ${evil}`, summary: `Summary ${evil}`, status: "pending", files: [{ path: "docs/README.md", action: "update" }] }],
      ["text", { delta: `Answer ${evil}` }], ["done", { ok: true }]]));
    await openKai(page);
    await ask(page, "x");
    await expect(page.locator("#chat-log")).toContainText(`Title ${evil}`);
    await expect(page.locator("#chat-log")).toContainText(`Summary ${evil}`);
    await expect(page.locator("#chat-log")).toContainText(`Reading ${evil}…`);
    await expect(page.locator("#chat-log")).toContainText(`Answer ${evil}`);
    expect(await page.locator("#chat-log img, #app img").count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  });
});

test("review dialog with a proposal whose title carries markup shows literal text", async ({ page }) => {
  await openSharedProposal(page);
  const evil = "<img src=x onerror=\"window.__pwned2=1\">";
  await page.evaluate(() => 0);
  await page.route("**/api/proposals/*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const real = await route.fetch();
    const body = await real.json();
    body.proposal.title = `T ${evil}`; body.proposal.summary = `S ${evil}`;
    return route.fulfill({ response: real, json: body });
  });
  await page.locator("#review-close").click();
  await page.locator("#chat-log li.card").getByRole("button", { name: "Review changes" }).click();
  await expect(page.locator("#review-title")).toContainText(`T ${evil}`);
  await expect(page.locator("#review-summary")).toHaveText(`S ${evil}`);
  expect(await page.locator("#review img").count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned2?: number }).__pwned2)).toBeUndefined();
});
