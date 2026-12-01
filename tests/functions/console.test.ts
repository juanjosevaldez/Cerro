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
  return fns[fn].default(new Request(`${ORIGIN}${path}`, { ...init, headers }), { ip: "203.0.113.7", requestId: "r1", params: init.params ?? {}, waitUntil: (p: Promise<unknown>) => pending.push(p) });
};
async function sse(res: Response) {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((raw) => ({ event: /^event: (.*)$/m.exec(raw)![1], data: JSON.parse(/^data: (.*)$/m.exec(raw)![1]) }));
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
    for (const [agent, model] of [["qa-engineer", "claude-sonnet-5-5"], ["open-meteo-integration", "claude-haiku-5-5"], ["security-engineer", "claude-opus-5-5"]]) {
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
