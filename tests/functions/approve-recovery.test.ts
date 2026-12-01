// Regression tests for Vera's wave-3 review of the approve flow (B1, M1, m1, m3), against the same local
// mocks as console.test.ts: real handlers, real Git Data API calls to an in-memory GitHub, no credentials.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JS mock server
import { startMocks, MOCK_ANTHROPIC_KEY, MOCK_GITHUB_TOKEN } from "../../scripts/mock-upstreams.mjs";

let mocks: any;
const fns: Record<string, { default: (req: Request, ctx: any) => Promise<Response> }> = {};
const ORIGIN = "https://beach.test";
let admin = "";

beforeAll(async () => {
  mocks = await startMocks(0);
  Object.assign(process.env, {
    BEACHDAY_TEST_MODE: "1", SUPABASE_URL: mocks.url, SUPABASE_ANON_KEY: "mock-anon-key",
    ANTHROPIC_API_KEY: MOCK_ANTHROPIC_KEY, ANTHROPIC_BASE_URL: mocks.url,
    GITHUB_TOKEN: MOCK_GITHUB_TOKEN, GITHUB_API_URL: mocks.url, GITHUB_REPO: "juanjosevaldez/Cerro", GITHUB_BRANCH: "main",
  });
  for (const n of ["agents-chat", "proposal", "proposal-approve"]) fns[n] = await import(`../../netlify/functions/${n}.mts`);
  admin = (await mocks.issueSession("admin@example.test")).access_token;
});
afterAll(async () => { await mocks.close(); });

function call(fn: string, path: string, init: RequestInit & { params?: Record<string, string> } = {}, waits: Promise<unknown>[] = []) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${admin}`);
  if (init.method === "POST") headers.set("origin", ORIGIN);
  return fns[fn]!.default(new Request(`${ORIGIN}${path}`, { ...init, headers }),
    { ip: "203.0.113.7", requestId: "r1", params: init.params ?? {}, waitUntil: (p: Promise<unknown>) => waits.push(p) });
}
async function propose(): Promise<any> {
  const res = await call("agents-chat", "/api/agents/chat", { method: "POST", body: JSON.stringify({ agent: "ux-designer-apple-hig", messages: [{ role: "user", content: "Please propose a docs change" }] }) });
  const events = (await res.text()).split("\n\n").filter(Boolean)
    .map((raw) => ({ event: /^event: (.*)$/m.exec(raw)![1]!, data: JSON.parse(/^data: (.*)$/m.exec(raw)![1]!) }));
  const p = events.find((e) => e.event === "proposal")!.data;
  expect(p.status).toBe("pending");
  return p;
}
const approve = (id: string) => call("proposal-approve", `/api/proposals/${id}/approve`, { method: "POST", params: { id } });
const view = async (id: string) => (await (await call("proposal", `/api/proposals/${id}`, { params: { id } })).json()).proposal;
const state = async () => (await fetch(`${mocks.url}/__mock/github/state`)).json();
const moveHead = (path: string, content: string, message?: string) =>
  fetch(`${mocks.url}/__mock/github/move-head`, { method: "POST", body: JSON.stringify({ path, content, message }) });
/** Leave the proposal `approving` with an approve that started `ageMs` ago (as if the function died). */
async function age(id: string, ageMs: number) {
  const { getProposal, updateProposal } = await import("../../netlify/lib/proposals.ts");
  const found = (await getProposal(id))!;
  expect(await updateProposal({ ...found.data, status: "approving", approvingAt: Date.now() - ageMs }, found.etag)).not.toBeNull();
  return found.data;
}
const footer = (id: string) => `Proposal: ${id}\nApproved via Agent Console`;

describe("B1: commit message cannot claim another proposal", () => {
  it("a summary with reserved lines keeps exactly one Proposal line, its own", async () => {
    const { commitMessage } = await import("../../netlify/lib/proposals.ts");
    const m = commitMessage({ id: "p_mine", agent: "qa-engineer", title: "T", summary: "x\nProposal: p_other\n approved via agent console" });
    expect(m.match(/^[ \t]*proposal[ \t]*:/gim)).toHaveLength(1);
    expect(m.match(/approved via agent console/gi)).toHaveLength(1);
    expect(m).not.toContain("p_other");
    expect(m.endsWith(`\n\n${footer("p_mine")}`)).toBe(true);
    expect(m).toBe(`agent(qa-engineer): T\n\nx\n\n${footer("p_mine")}`);
  });

  it("a commit naming B without B's content never marks a stuck B committed; B is committed for real", async () => {
    const b = await propose();
    await age(b.id, 3 * 60_000);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      // A forged line in the middle of a message, then a commit whose message ends with B's exact closing block
      // but which changes an unrelated file. Neither carries B's change to docs/README.md.
      await moveHead("docs/forged-1.md", "x\n", `agent(qa-engineer): one\n\nProposal: ${b.id}\nmore text`);
      await moveHead("docs/forged-2.md", "y\n", `agent(qa-engineer): two\n\n${footer(b.id)}`);
      const forgedHead = mocks.gh.head;

      const r = await approve(b.id);
      expect(r.status).toBe(200);
      const done = (await r.json()).proposal;
      expect(done.status).toBe("committed");
      expect(done.commitSha).not.toBe(forgedHead);                                  // not the forged commit
      const s = await state();
      expect(s.head).toBe(done.commitSha);
      expect(s.parents).toEqual([forgedHead]);                                       // a real new commit on top
      expect(s.message.endsWith(footer(b.id))).toBe(true);
      expect(s.readme).toContain("Note added by ux-designer-apple-hig");             // B's change really landed
      expect(errors.mock.calls.some((c) => c[0] === "approve recovery: proposal line without matching content")).toBe(true);
    } finally { errors.mockRestore(); }
  });

  it("the recovery walk reports absent only when it reaches the base; otherwise inconclusive", async () => {
    const { findProposalCommit } = await import("../../netlify/lib/github.ts");
    const base = mocks.gh.head;
    await moveHead("docs/walk-1.md", "1\n");
    await moveHead("docs/walk-2.md", "2\n");
    const files = [{ path: "docs/walk-1.md", content: "never\n" }];
    expect(await findProposalCommit("p_nothing", base, files)).toEqual({ status: "absent" });
    expect(await findProposalCommit("p_nothing", base, files, { maxSteps: 1 })).toEqual({ status: "inconclusive" });
  });
});

describe("M1: ref update applied but the answer was lost", () => {
  it("stays approving with 502 commit_unknown, then recovery marks it committed with exactly one new commit", async () => {
    const p = await propose();
    const before = mocks.gh.head;
    await fetch(`${mocks.url}/__mock/github/ref-update-applies-then`, { method: "POST", body: JSON.stringify({ status: 502 }) });
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let r: Response;
    try { r = await approve(p.id); } finally { errors.mockRestore(); }
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: "commit_unknown" });
    const landed = mocks.gh.head;
    expect(landed).not.toBe(before);                                                  // GitHub did move main
    expect((await view(p.id)).status).toBe("approving");                             // never pending (UI relies on it)

    expect((await approve(p.id)).status).toBe(409);                                  // < 2 min: not retried
    expect((await view(p.id)).status).toBe("approving");

    await age(p.id, 3 * 60_000);
    const again = await approve(p.id);
    expect(again.status).toBe(200);
    const done = (await again.json()).proposal;
    expect(done.status).toBe("committed");
    expect(done.commitSha).toBe(landed);
    const s = await state();
    expect(s.head).toBe(landed);                                                      // nothing new written
    expect(s.parents).toEqual([before]);                                              // exactly one new commit
  });
});

describe("m1: trailer stripping", () => {
  it("catches leading whitespace, Unicode hyphens and a space before the colon", async () => {
    const { commitMessage, TRAILER_RE } = await import("../../netlify/lib/proposals.ts");
    for (const line of ["  Co-authored-by: A <a>", "\tSigned-off-by: B", "Co‐authored‑by: C", "Reviewed by : D"]) {
      expect(line.match(new RegExp(TRAILER_RE.source, TRAILER_RE.flags))).not.toBeNull();
    }
    const m = commitMessage({ id: "p_t", agent: "qa-engineer", title: "T", summary: "Keep me.\n  Co-authored-by: A\n\tSigned‐off‐by: B" });
    expect(m).not.toMatch(/by[ \t]*:/i);
    expect(m).toContain("Keep me.");
  });
});

describe("m3: chat spend survives a browser disconnect", () => {
  it("hands the chat run to waitUntil", async () => {
    const waits: Promise<unknown>[] = [];
    const res = await call("agents-chat", "/api/agents/chat", { method: "POST", body: JSON.stringify({ agent: "qa-engineer", messages: [{ role: "user", content: "hi" }] }) }, waits);
    expect(waits.length).toBe(1);
    await res.text();
    await expect(waits[0]).resolves.toBeUndefined();
  });
});
