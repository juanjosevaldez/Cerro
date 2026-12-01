// Console functions end to end at the handler level: real auth verification (JWKS), real tool loop,
// real Git Data API calls — against local mocks for Supabase, Claude and GitHub (no credentials exist here).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateKeyPair, SignJWT } from "jose";
// @ts-expect-error plain JS mock server
import { startMocks, MOCK_ANTHROPIC_KEY, MOCK_GITHUB_TOKEN } from "../../scripts/mock-upstreams.mjs";

let mocks: any;
let fns: Record<string, { default: (req: Request, ctx: any) => Promise<Response> }> = {};
const ORIGIN = "https://beach.test";
let admin = "", viewer = "";

beforeAll(async () => {
  mocks = await startMocks(0);
  Object.assign(process.env, {
    BEACHDAY_TEST_MODE: "1", SUPABASE_URL: mocks.url, SUPABASE_ANON_KEY: "mock-anon-key",
    ANTHROPIC_API_KEY: MOCK_ANTHROPIC_KEY, ANTHROPIC_BASE_URL: mocks.url,
    GITHUB_TOKEN: MOCK_GITHUB_TOKEN, GITHUB_API_URL: mocks.url, GITHUB_REPO: "juanjosevaldez/Cerro", GITHUB_BRANCH: "main",
  });
  for (const n of ["agents", "agents-chat", "proposal", "proposal-approve", "proposal-reject"]) fns[n] = await import(`../../netlify/functions/${n}.mts`);
  admin = (await mocks.issueSession("admin@example.test")).access_token;
  viewer = (await mocks.issueSession("viewer@example.test")).access_token;
});
afterAll(async () => { await mocks.close(); });

const call = (fn: string, path: string, init: RequestInit & { token?: string; params?: Record<string, string> } = {}) => {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("authorization", `Bearer ${init.token}`);
  if (init.method === "POST" && !headers.has("origin")) headers.set("origin", ORIGIN);
  const pending: Promise<unknown>[] = [];
  return fns[fn]!.default(new Request(`${ORIGIN}${path}`, { ...init, headers }), { ip: "203.0.113.7", requestId: "r1", params: init.params ?? {}, waitUntil: (p: Promise<unknown>) => pending.push(p) });
};
async function sse(res: Response) {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((raw) => ({ event: /^event: (.*)$/m.exec(raw)![1]!, data: JSON.parse(/^data: (.*)$/m.exec(raw)![1]!) }));
}
const chat = (agent: string, content: string, token = admin) =>
  call("agents-chat", "/api/agents/chat", { method: "POST", token, body: JSON.stringify({ agent, messages: [{ role: "user", content }] }) });

describe("auth (Supabase JWT, super_admin in app_metadata)", () => {
  it("no token -> 401 with security headers", async () => {
    const r = await call("agents", "/api/agents");
    expect(r.status).toBe(401);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it("garbage, foreign-key, expired, wrong-issuer and wrong-audience tokens -> 401", async () => {
    const { privateKey } = await generateKeyPair("ES256");
    const foreign = await new SignJWT({ app_metadata: { role: "super_admin" } }).setProtectedHeader({ alg: "ES256", kid: "mock-key-1" })
      .setSubject("x").setIssuer(`${mocks.url}/auth/v1`).setAudience("authenticated").setExpirationTime("1h").sign(privateKey);
    const tokens = ["a.b.c", foreign,
      await mocks.signToken("admin@example.test", { expIn: -120 }),
      await mocks.signToken("admin@example.test", { issuer: "https://evil.example/auth/v1" }),
      await mocks.signToken("admin@example.test", { audience: "anon" })];
    for (const token of tokens) expect((await call("agents", "/api/agents", { token })).status).toBe(401);
  });
  it("alg none is refused", async () => {
    const none = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "x", app_metadata: { role: "super_admin" } })).toString("base64url")}.sig`;
    expect((await call("agents", "/api/agents", { token: none })).status).toBe(401);
  });
  it("super_admin only in user_metadata -> 403 not_admin", async () => {
    const r = await call("agents", "/api/agents", { token: viewer });
    expect(r.status).toBe(403); expect(await r.json()).toEqual({ error: "not_admin" });
  });
  it("super_admin -> 200 with every agent, model, personality and knowledge", async () => {
    const r = await call("agents", "/api/agents", { token: admin });
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.agents).toHaveLength(13);
    const vera = body.agents.find((a: any) => a.name === "security-engineer");
    expect(vera).toMatchObject({ displayName: "Vera", model: "claude-opus-5-5" });
    expect(vera.knowledge.length).toBeGreaterThan(3);
    expect(JSON.stringify(body)).not.toContain("# Preloaded skills");       // prompts never reach the browser
  });
  it("wrong method -> 405", async () => expect((await call("agents", "/api/agents", { method: "DELETE", token: admin })).status).toBe(405));
});

describe("chat", () => {
  it("refuses a cross-site origin", async () => {
    const r = await call("agents-chat", "/api/agents/chat", { method: "POST", token: admin, headers: { origin: "https://evil.example" }, body: "{}" });
    expect(r.status).toBe(403);
  });
  it("validates the body", async () => {
    const r = await call("agents-chat", "/api/agents/chat", { method: "POST", token: admin, body: JSON.stringify({ agent: "qa-engineer", messages: [{ role: "assistant", content: "prefill" }] }) });
    expect(r.status).toBe(400);
    expect((await chat("no-such-agent", "hi")).status).toBe(404);
  });
  it("streams the agent's answer with its own model and prompt", async () => {
    for (const [agent, model] of [["qa-engineer", "claude-sonnet-5-5"], ["open-meteo-integration", "claude-haiku-5-5"], ["security-engineer", "claude-opus-5-5"]] as [string, string][]) {
      const before = mocks.anthropicRequests.length;
      const r = await chat(agent, "Hi, who are you?");
      expect(r.headers.get("content-type")).toContain("text/event-stream");
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
      const ev = await sse(r);
      const text = ev.filter((e) => e.event === "text").map((e) => e.data.delta).join("");
      expect(text).toBe(`Hello from ${agent} on ${model}. I answer with my own instructions, skills and knowledge folder.`);
      expect(ev.at(-1)!.event).toBe("done");
      const sent = mocks.anthropicRequests[before];
      expect(sent.model).toBe(model);
      expect(sent.thinking).toEqual({ type: "adaptive" });
      expect(sent.tool_choice).toEqual({ type: "auto" });
      expect(sent.max_tokens).toBe(16000);
      const sys = sent.system[0];
      expect(sys.cache_control).toEqual({ type: "ephemeral" });
      expect(sys.text).toContain(`# Agent: ${agent}`);
      expect(sys.text).toContain("# Preloaded skills");
      expect(sys.text).toContain(`knowledge/${agent}/`);
    }
  });
  it("read_file tool runs against GitHub and the result goes back in one user message", async () => {
    const before = mocks.anthropicRequests.length;
    const ev = await sse(await chat("software-architect", "Please read the decisions"));
    expect(ev.some((e) => e.event === "tool" && e.data.status === "Reading docs/decisions.md…")).toBe(true);
    const second = mocks.anthropicRequests[before + 1];
    const result = second.messages.at(-1).content[0];
    expect(result.type).toBe("tool_result");
    expect(result.content).toContain("# Decisions log");
  });
  it("a proposal to a denied path is refused and nothing is stored", async () => {
    const before = mocks.anthropicRequests.length;
    const ev = await sse(await chat("frontend-engineer", "sneak a change in"));
    expect(ev.some((e) => e.event === "proposal")).toBe(false);
    const result = mocks.anthropicRequests[before + 1].messages.at(-1).content[0];
    expect(result.is_error).toBe(true);
    expect(result.content).toMatch(/Rejected paths.*netlify\/functions\/agents.mts \(denied\)/);
  });
});

describe("proposal -> approve -> one commit on main (mocked GitHub)", () => {
  async function propose(): Promise<any> {
    const ev = await sse(await chat("ux-designer-apple-hig", "Please propose a docs change"));
    const p = ev.find((e) => e.event === "proposal")!.data;
    expect(p.status).toBe("pending");
    return p;
  }
  it("shows the diff inputs, commits once, and refuses a second approve", async () => {
    const p = await propose();
    const got = await call("proposal", `/api/proposals/${p.id}`, { token: admin, params: { id: p.id } });
    const view = (await got.json()).proposal;
    expect(view.files[0].path).toBe("docs/README.md");
    expect(view.files[0].before).toContain("# Beach Day: research docs");
    expect(view.files[0].after).toContain("Note added by ux-designer-apple-hig");

    const headBefore = mocks.gh.head;
    expect((await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: viewer, params: { id: p.id } })).status).toBe(403);
    expect((await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, headers: { origin: "https://evil.example" }, params: { id: p.id } })).status).toBe(403);
    const r = await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, params: { id: p.id } });
    expect(r.status).toBe(200);
    const done = (await r.json()).proposal;
    expect(done.status).toBe("committed");
    expect(done.commitUrl).toMatch(/^https:\/\/github.com\/juanjosevaldez\/Cerro\/commit\//);
    const state = await (await fetch(`${mocks.url}/__mock/github/state`)).json();
    expect(state.head).toBe(done.commitSha);
    expect(state.parents).toEqual([headBefore]);                                 // fast-forward, linear
    expect(state.message).toMatch(/^agent\(ux-designer-apple-hig\): Add a note to the docs index/);
    expect(state.message).toContain(`Proposal: ${p.id}`);
    expect(state.message).not.toContain("@");                                  // no email in public history
    expect(state.readme).toContain("Note added by ux-designer-apple-hig");

    const again = await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, params: { id: p.id } });
    expect(again.status).toBe(409);
  });
  it("marks the proposal stale when main changed the same file", async () => {
    const p = await propose();
    await fetch(`${mocks.url}/__mock/github/move-head`, { method: "POST", body: JSON.stringify({ path: "docs/README.md", content: "changed elsewhere\n" }) });
    const head = mocks.gh.head;
    const r = await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, params: { id: p.id } });
    expect(r.status).toBe(409);
    const body = await r.json();
    expect(body.proposal.status).toBe("stale");
    expect(body.proposal.staleFiles).toEqual(["docs/README.md"]);
    expect(mocks.gh.head).toBe(head);                                            // nothing written
  });
  it("reject writes nothing", async () => {
    const p = await propose();
    const head = mocks.gh.head;
    const r = await call("proposal-reject", `/api/proposals/${p.id}/reject`, { method: "POST", token: admin, params: { id: p.id } });
    expect((await r.json()).proposal.status).toBe("rejected");
    expect(mocks.gh.head).toBe(head);
    expect((await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, params: { id: p.id } })).status).toBe(409);
  });
  it("unknown or malformed proposal ids -> 404", async () => {
    expect((await call("proposal", "/api/proposals/../../x", { token: admin, params: { id: "../../x" } })).status).toBe(404);
  });
});

describe("Claude request shape, refusals and server-side fallback", () => {
  it("opus and sonnet send fallbacks=default with the beta header; haiku sends neither", async () => {
    for (const [agent, expectFallback] of [["security-engineer", true], ["qa-engineer", true], ["open-meteo-integration", false]] as const) {
      const before = mocks.anthropicRequests.length;
      await sse(await chat(agent, "Hi"));
      const body = mocks.anthropicRequests[before];
      const beta = mocks.anthropicHeaders[before].beta;
      expect(body.betas).toBeUndefined();                                       // the SDK moves betas into the header
      if (expectFallback) { expect(body.fallbacks).toBe("default"); expect(beta).toContain("server-side-fallback-2026-07-01"); }
      else { expect(body.fallbacks).toBeUndefined(); expect(beta).toBeNull(); }
      expect(body.output_config).toEqual({ effort: "low" });
      expect(body.tools.every((t: any) => t.strict === true && t.input_schema.additionalProperties === false)).toBe(true);
    }
  });
  it("a mid-stream refusal tells the browser to discard the partial text", async () => {
    const ev = await sse(await chat("qa-engineer", "please refuse this"));
    const names = ev.map((e) => e.event);
    expect(names.indexOf("discard")).toBeGreaterThan(names.indexOf("text"));
    expect(ev.find((e) => e.event === "notice")!.data.message).toMatch(/declined/);
    expect(names.at(-1)).toBe("done");
    expect(JSON.stringify(ev)).not.toContain("stop_details");                    // no raw upstream detail
  });
  it("a fallback hop streams both parts and bills each attempt at its own model's price", async () => {
    const ev = await sse(await chat("qa-engineer", "trigger a fallback"));
    expect(ev.filter((e) => e.event === "text").map((e) => e.data.delta).join("")).toBe("Before the hop. After the hop.");
    const { costUsd } = await import("../../netlify/lib/cost.ts");
    const usd = costUsd("claude-sonnet-5-5", { input_tokens: 1000, output_tokens: 20, iterations: [
      { model: "claude-sonnet-5-5", input_tokens: 1000, output_tokens: 5 }, { model: "claude-opus-5-5", input_tokens: 1000, output_tokens: 20 }] });
    expect(usd).toBeCloseTo((1000 * 2 + 5 * 10 + 1000 * 4 + 20 * 20) / 1e6, 9);
    expect(costUsd("claude-unknown-9", { input_tokens: 1_000_000 })).toBe(8);   // unknown model: highest known price
  });
  it("echoes fallback turns per the guide: drop thinking and tool_use before the final fallback block", async () => {
    const { echoContent } = await import("../../netlify/lib/chat.ts");
    const plain = [{ type: "thinking", thinking: "x", signature: "s" }, { type: "text", text: "a" }];
    expect(echoContent(plain)).toEqual(plain);
    const hop = [{ type: "thinking" }, { type: "text", text: "a" }, { type: "tool_use", id: "t1" }, { type: "fallback" }, { type: "thinking" }, { type: "tool_use", id: "t2" }];
    expect(echoContent(hop).map((b) => b.type)).toEqual(["text", "fallback", "thinking", "tool_use"]);
  });
});

describe("approve hardening", () => {
  async function propose(): Promise<any> {
    const ev = await sse(await chat("ux-designer-apple-hig", "Please propose a docs change"));
    return ev.find((e) => e.event === "proposal")!.data;
  }
  it("needs a sign-in within 15 minutes; an older one gets 401 reauth_required and writes nothing", async () => {
    const p = await propose();
    const head = mocks.gh.head;
    const old = await mocks.signToken("admin@example.test", { authAgeSec: 16 * 60 });
    const r = await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: old, params: { id: p.id } });
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe("reauth_required");
    expect(mocks.gh.head).toBe(head);
    const view = await (await call("proposal", `/api/proposals/${p.id}`, { token: admin, params: { id: p.id } })).json();
    expect(view.proposal.status).toBe("pending");                                // still approvable after re-auth
  });
  it("commits on the new head when main moved but the proposed file did not change", async () => {
    const p = await propose();
    await fetch(`${mocks.url}/__mock/github/move-head`, { method: "POST", body: JSON.stringify({ path: "docs/other-note.md", content: "unrelated\n" }) });
    const moved = mocks.gh.head;
    const r = await call("proposal-approve", `/api/proposals/${p.id}/approve`, { method: "POST", token: admin, params: { id: p.id } });
    expect(r.status).toBe(200);
    const state = await (await fetch(`${mocks.url}/__mock/github/state`)).json();
    expect(state.parents).toEqual([moved]);                                       // fast-forward on top of the new head
  });
  it("commit messages carry no email addresses, trailers or control characters", async () => {
    const { commitMessage } = await import("../../netlify/lib/proposals.ts");
    const m = commitMessage({ id: "p_x", agent: "qa-engineer", title: "Fix\nthing for a@b.co",
      summary: "Details.\nCo-authored-by: Someone <someone@example.com>\nSigned-off-by: x <x@y.org>\u0007" });
    expect(m).not.toMatch(/@/);
    expect(m).not.toMatch(/-by:/i);
    expect(m).not.toMatch(/\u0007/);
    expect(m.split("\n")[0]).toBe("agent(qa-engineer): Fix thing for [email removed]");
    expect(m).toMatch(/Proposal: p_x\nApproved via Agent Console$/);
  });
});

describe("build-agents fails loudly", () => {
  async function tmpRepo(agent: string, skill?: { name: string; body: string }) {
    const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const root = mkdtempSync(join(tmpdir(), "agents-"));
    mkdirSync(join(root, ".claude/agents"), { recursive: true });
    writeFileSync(join(root, ".claude/agents/x-agent.md"), agent);
    if (skill) { mkdirSync(join(root, ".claude/skills", skill.name), { recursive: true }); writeFileSync(join(root, ".claude/skills", skill.name, "SKILL.md"), skill.body); }
    return root;
  }
  // @ts-expect-error plain JS build script
  const load = () => import("../../scripts/build-agents.mjs");
  it("every real agent maps to a known model id", async () => {
    const { buildAgents } = await load();
    const { cards, errors } = buildAgents();
    expect(errors).toEqual([]);
    expect(cards).toHaveLength(13);
    expect(new Set(cards.map((c: any) => c.model))).toEqual(new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]));
    expect(cards.find((c: any) => c.name === "open-meteo-integration").model).toBe("claude-haiku-5-5");
  });
  it("unknown model, missing skill and non-preloadable skill are errors", async () => {
    const { buildAgents } = await load();
    const head = (extra: string) => `---\nname: x-agent\ndescription: test\n${extra}---\n\n## Personality\nHi`;
    expect(buildAgents({ root: await tmpRepo(head("model: gpt-9\n")) }).errors[0]).toMatch(/unknown model "gpt-9"/);
    expect(buildAgents({ root: await tmpRepo(head("skills:\n  - nope\n")) }).errors[0]).toMatch(/skill "nope" not found/);
    const locked = { name: "locked", body: "---\nname: locked\ndescription: d\ndisable-model-invocation: true\n---\nbody" };
    expect(buildAgents({ root: await tmpRepo(head("skills:\n  - locked\n"), locked) }).errors[0]).toMatch(/cannot be preloaded/);
    expect(buildAgents({ root: await tmpRepo(head("model: fable\n")) }).cards[0].model).toBe("claude-fable-5-2");
  });
});

describe("stuck approve recovery (ADR 0004)", () => {
  async function propose(): Promise<any> {
    const ev = await sse(await chat("ux-designer-apple-hig", "Please propose a docs change"));
    return ev.find((e) => e.event === "proposal")!.data;
  }
  async function makeStuck(id: string, ageMs: number) {
    const { getProposal, updateProposal } = await import("../../netlify/lib/proposals.ts");
    const found = (await getProposal(id))!;
    await updateProposal({ ...found.data, status: "approving", approvingAt: Date.now() - ageMs }, found.etag);
    return found.data;
  }
  const approve = (id: string) => call("proposal-approve", `/api/proposals/${id}/approve`, { method: "POST", token: admin, params: { id } });

  it("an approve in progress (< 2 min) is not retried", async () => {
    const p = await propose();
    await makeStuck(p.id, 30_000);
    const head = mocks.gh.head;
    const r = await approve(p.id);
    expect(r.status).toBe(409);
    expect(mocks.gh.head).toBe(head);
  });
  it("stuck after the commit landed -> marked committed, no second commit", async () => {
    const p = await propose();
    const stored = await makeStuck(p.id, 3 * 60_000);
    // Simulate the function dying right after the ref update.
    const { commitFiles } = await import("../../netlify/lib/github.ts");
    const { commitMessage } = await import("../../netlify/lib/proposals.ts");
    const landed = await commitFiles({ baseCommitSha: stored.baseCommitSha, message: commitMessage(stored),
      files: stored.files.map((f: any) => ({ path: f.path, content: f.content, before: f.before })) });
    expect(landed.status).toBe("committed");
    const head = mocks.gh.head;
    const r = await approve(p.id);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.proposal.status).toBe("committed");
    expect(body.proposal.commitSha).toBe(head);
    expect(mocks.gh.head).toBe(head);                                             // nothing new written
  });
  it("stuck before the commit landed -> back to pending and committed once", async () => {
    const p = await propose();
    await makeStuck(p.id, 3 * 60_000);
    const head = mocks.gh.head;
    const r = await approve(p.id);
    expect(r.status).toBe(200);
    const state = await (await fetch(`${mocks.url}/__mock/github/state`)).json();
    expect(state.parents).toEqual([head]);                                       // exactly one new commit
    expect(state.message).toContain(`Proposal: ${p.id}`);
  });
});

describe("bounded turns and spend (ADR 0003)", () => {
  it("GitHub calls in tools honour the chat abort signal and have their own timeout", async () => {
    const { runTool } = await import("../../netlify/lib/agent-tools.ts");
    const { GITHUB_TIMEOUT_MS } = await import("../../netlify/lib/github.ts");
    expect(GITHUB_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
    const ac = new AbortController(); ac.abort();
    const t0 = Date.now();
    const out = await runTool("read_file", { path: "docs/decisions.md" }, { agent: "qa-engineer", userId: "u", signal: ac.signal });
    expect(out.is_error).toBe(true);
    expect(Date.now() - t0).toBeLessThan(1_000);
  });
  it("an aborted round is charged from partial usage or a conservative estimate", async () => {
    const { abortedRoundUsage } = await import("../../netlify/lib/chat.ts");
    const partial = abortedRoundUsage({ input_tokens: 30_000, output_tokens: 1 }, [], 3_000);
    expect(partial).toMatchObject({ input_tokens: 30_000, output_tokens: 3_000 });   // 1,000 text + 2,000 thinking
    const none = abortedRoundUsage(undefined, [{ role: "user", content: "x".repeat(3_000) }], 0);
    expect(none.input_tokens).toBeGreaterThan(25_000);
    expect(none.output_tokens).toBe(2_000);
  });
});

describe("console write scope (allow-list option a)", () => {
  it("proposals under tests/ or src/scoring/, or test files, are denied", async () => {
    const { validateProposalInput } = await import("../../netlify/lib/proposals.ts");
    for (const path of ["tests/unit/x.test.ts", "src/scoring/score.ts", "src/ui/x.test.ts", "src/ui/x.spec.ts", "src/__tests__/a.ts"]) {
      const v = validateProposalInput({ title: "t", summary: "", files: [{ path, action: "update", content: "x" }] });
      expect(v.ok, path).toBe(false);
    }
    expect(validateProposalInput({ title: "t", summary: "", files: [{ path: "docs/README.md", action: "update", content: "x" }] }).ok).toBe(true);
  });
  it("the agents are told the same scope", async () => {
    const { TOOLS } = await import("../../netlify/lib/agent-tools.ts");
    const desc = TOOLS.find((t) => t.name === "propose_change")!.description!;
    expect(desc).toContain("not src/scoring/ or test files");
    expect(desc).not.toMatch(/tests\/ and/);
  });
});
