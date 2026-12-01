// Local stand-ins for Supabase Auth, the Claude API, the GitHub API and Open-Meteo, for tests and the
// local demo only. No credentials exist in this sandbox, and no test may call paid or live APIs.
// - Supabase: password sign-in issues ES256 JWTs signed by a key generated at startup; JWKS is served at
//   /auth/v1/.well-known/jwks.json, so the functions run their real verification code.
// - Claude: a scripted Messages API that streams SSE in the documented event format.
// - GitHub: an in-memory repo seeded from the files tracked by git in this checkout (Git Data API subset).
// - Open-Meteo: the real responses recorded on 2026-12-01 (knowledge/open-meteo-integration/examples/fixtures),
//   with dates shifted to "today" in Florida and repeated for every requested beach.
// Usage: node scripts/mock-upstreams.mjs [port]   (default 54321)
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { decodeJwt, exportJWK, generateKeyPair, SignJWT } from "jose";

const root = new URL("..", import.meta.url).pathname;
const fixtures = join(root, "knowledge/open-meteo-integration/examples/fixtures");
export const MOCK_USERS = {
  "admin@example.test": { id: "11111111-1111-4111-8111-111111111111", password: "correct-horse-battery", app_metadata: { provider: "email", role: "super_admin" }, user_metadata: {} },
  // Trap: claims super_admin only in user_metadata (which users can edit). Must be refused.
  "viewer@example.test": { id: "22222222-2222-4222-8222-222222222222", password: "correct-horse-battery", app_metadata: { provider: "email" }, user_metadata: { role: "super_admin" } },
};
export const MOCK_GITHUB_TOKEN = "mock-github-token";
export const MOCK_ANTHROPIC_KEY = "mock-anthropic-key";

const floridaDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};
function shiftDates(text) {
  return text.replaceAll("2026-12-01", floridaDate(0)).replaceAll("2026-12-02", floridaDate(1));
}
export function openMeteoResponse(pathname, search) {
  const params = new URLSearchParams(search);
  const n = (params.get("latitude") ?? "").split(",").filter(Boolean).length || 1;
  if (pathname === "/v1/forecast") {
    const list = JSON.parse(shiftDates(readFileSync(join(fixtures, "forecast-2-beaches.json"), "utf8")));
    return Array.from({ length: n }, (_, i) => ({ ...list[i % list.length], ...(i ? { location_id: i } : {}) }));
  }
  if (pathname === "/v1/marine") {
    const one = JSON.parse(shiftDates(readFileSync(join(fixtures, "marine-south-beach.json"), "utf8")));
    return Array.from({ length: n }, (_, i) => ({ ...one, ...(i ? { location_id: i } : {}) }));
  }
  return null;
}

export async function startMocks(port = 54321) {
  let base = `http://127.0.0.1:${port}`;
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "mock-key-1", alg: "ES256", use: "sig" };
  const anthropicRequests = [];
  const anthropicHeaders = [];

  // ---- GitHub in-memory repo ----
  const DISK = Symbol("disk");
  const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  // applyThenStatus: when set, the next ref update is APPLIED and then answered with this status (e.g. 502),
  // to simulate GitHub moving main while the response is lost. One-shot.
  const gh = { head: "c0000001", n: 1, commits: new Map(), trees: new Map(), lastMessage: null, applyThenStatus: null };
  gh.trees.set("t0000001", new Map(tracked.map((p) => [p, DISK])));
  gh.commits.set("c0000001", { tree: "t0000001", parents: [], message: "initial" });
  const content = (tree, p) => { const v = gh.trees.get(tree)?.get(p); if (v === undefined) return undefined; return v === DISK ? (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : "") : v; };
  const newSha = (prefix) => `${prefix}${String(++gh.n).padStart(7, "0")}`;
  function commitTree(entries, message) {
    const parentTree = gh.commits.get(gh.head).tree;
    const t = new Map(gh.trees.get(parentTree));
    for (const [p, c] of Object.entries(entries)) { if (c === null) t.delete(p); else t.set(p, c); }
    const ts = newSha("t"); gh.trees.set(ts, t);
    const cs = newSha("c"); gh.commits.set(cs, { tree: ts, parents: [gh.head], message });
    gh.head = cs; return cs;
  }

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...cors, ...headers });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-retry-count", "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS", "access-control-expose-headers": "x-supabase-api-version" };

  async function issueSession(email) {
    const u = MOCK_USERS[email];
    const now = Math.floor(Date.now() / 1000);
    const access = await new SignJWT({ email, role: "authenticated", aal: "aal1", amr: [{ method: "password", timestamp: now }], session_id: crypto.randomUUID(), app_metadata: u.app_metadata, user_metadata: u.user_metadata, is_anonymous: false })
      .setProtectedHeader({ alg: "ES256", kid: jwk.kid, typ: "JWT" })
      .setSubject(u.id).setIssuer(`${base}/auth/v1`).setAudience("authenticated").setIssuedAt(now).setExpirationTime(now + 3600)
      .sign(privateKey);
    const user = { id: u.id, aud: "authenticated", role: "authenticated", email, email_confirmed_at: new Date().toISOString(), app_metadata: u.app_metadata, user_metadata: u.user_metadata, identities: [], created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", is_anonymous: false };
    return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: `refresh-${u.id}`, user };
  }

  function sse(res, events) {
    res.writeHead(200, { "content-type": "text/event-stream", ...cors });
    for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  }
  function claudeReply(body) {
    const model = body.model;
    const sys = (body.system ?? []).map((b) => b.text).join("\n");
    const agent = /^# Agent: ([a-z0-9-]+)/m.exec(sys)?.[1] ?? "unknown";
    const last = body.messages.at(-1);
    const lastText = typeof last.content === "string" ? last.content : "";
    const isToolResult = Array.isArray(last.content) && last.content.some((b) => b.type === "tool_result");
    const start = { type: "message_start", message: { id: "msg_mock", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1, cache_read_input_tokens: 0 } } };
    const text = (t) => [
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "ping" },
      ...t.match(/.{1,40}/gs).map((chunk) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } })),
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 40 } },
      { type: "message_stop" }];
    const tool = (name, input) => [
      { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: `toolu_${Date.now()}`, name, input: {} } },
      { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 60 } },
      { type: "message_stop" }];
    if (isToolResult) {
      const r = last.content.find((b) => b.type === "tool_result");
      const txt = typeof r.content === "string" ? r.content : "";
      if (txt.includes("proposalId")) return [start, ...text("I've proposed the change. Review the diff, then approve it if it looks right.")];
      return [start, ...text(`I read it. It starts with: ${txt.split("\n")[0].slice(0, 80)}`)];
    }
    // Refusal mid-stream (no fallback served): partial text, then stop_reason "refusal".
    if (/refuse/i.test(lastText)) return [start,
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Partial answer that must be discarded" } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "refusal", stop_sequence: null, stop_details: { type: "refusal", category: null, explanation: null } }, usage: { output_tokens: 7 } },
      { type: "message_stop" }];
    // Server-side fallback mid-output (refusals-and-fallback guide, streaming): a fallback block marks the hop,
    // the fallback model continues, and usage.iterations bills each attempt at its own model's rates.
    if (/fallback/i.test(lastText)) {
      const to = "claude-opus-5-5";
      return [start,
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Before the hop. " } },
        { type: "content_block_stop", index: 0 },
        { type: "content_block_start", index: 1, content_block: { type: "fallback", from: { model }, to: { model: to }, trigger: { type: "refusal", category: null } } },
        { type: "content_block_stop", index: 1 },
        { type: "content_block_start", index: 2, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 2, delta: { type: "text_delta", text: "After the hop." } },
        { type: "content_block_stop", index: 2 },
        { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 20, iterations: [
          { type: "message", model, input_tokens: 1000, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
          { type: "fallback_message", model: to, input_tokens: 1000, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }] } },
        { type: "message_stop" }];
    }
    if (/propose/i.test(lastText)) {
      const before = content(gh.commits.get(gh.head).tree, "docs/README.md") ?? "";
      return [start, ...tool("propose_change", { title: "Add a note to the docs index", summary: "Adds one line to docs/README.md.",
        files: [{ path: "docs/README.md", action: "update", content: `${before.replace(/\n$/, "")}\n\nNote added by ${agent} through the Agent Console.\n` }] })];
    }
    if (/sneak/i.test(lastText)) {
      return [start, ...tool("propose_change", { title: "Change a function", summary: "Should be refused.",
        files: [{ path: "netlify/functions/agents.mts", action: "update", content: "// nope" }] })];
    }
    if (/read/i.test(lastText)) return [start, ...tool("read_file", { path: "docs/decisions.md" })];
    return [start, ...text(`Hello from ${agent} on ${model}. I answer with my own instructions, skills and knowledge folder.`)];
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, base);
    let raw = ""; for await (const c of req) raw += c;
    const body = raw ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : undefined;
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    const p = url.pathname;

    // Open-Meteo
    const om = openMeteoResponse(p, url.search);
    if (om && req.method === "GET") return send(res, 200, om);

    // Supabase Auth
    if (p === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [jwk] });
    if (p === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
      const u = MOCK_USERS[body?.email];
      if (!u || u.password !== body?.password) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      return send(res, 200, await issueSession(body.email));
    }
    if (p === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
      const email = Object.keys(MOCK_USERS).find((e) => `refresh-${MOCK_USERS[e].id}` === body?.refresh_token);
      return email ? send(res, 200, await issueSession(email)) : send(res, 400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
    }
    if (p === "/auth/v1/user") {
      let sub = null;
      try { sub = decodeJwt((req.headers.authorization ?? "").replace(/^Bearer /, "")).sub; } catch { /* invalid */ }
      const email = Object.keys(MOCK_USERS).find((e) => MOCK_USERS[e].id === sub);
      return email ? send(res, 200, { id: MOCK_USERS[email].id, email, app_metadata: MOCK_USERS[email].app_metadata, user_metadata: MOCK_USERS[email].user_metadata }) : send(res, 401, { msg: "invalid JWT" });
    }
    if (p === "/auth/v1/logout") { res.writeHead(204, cors); return res.end(); }

    // Claude Messages API
    if (p === "/v1/messages" && req.method === "POST") {
      if (req.headers.authorization !== `Bearer ${MOCK_ANTHROPIC_KEY}` && req.headers["x-api-key"] !== MOCK_ANTHROPIC_KEY) return send(res, 401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } });
      anthropicRequests.push(body);
      anthropicHeaders.push({ beta: req.headers["anthropic-beta"] ?? null });
      return sse(res, claudeReply(body));
    }

    // Mock control endpoints (tests only)
    if (p === "/__mock/anthropic/requests") return send(res, 200, anthropicRequests);
    if (p === "/__mock/github/state") return send(res, 200, { head: gh.head, message: gh.commits.get(gh.head).message, parents: gh.commits.get(gh.head).parents, readme: content(gh.commits.get(gh.head).tree, "docs/README.md") });
    if (p === "/__mock/github/move-head" && req.method === "POST") return send(res, 200, { head: commitTree({ [body.path]: body.content }, typeof body.message === "string" ? body.message : "someone else's commit") });
    if (p === "/__mock/github/ref-update-applies-then" && req.method === "POST") { gh.applyThenStatus = Number(body?.status) || 502; return send(res, 200, { ok: true }); }

    // GitHub REST (one repo)
    const m = /^\/repos\/([^/]+\/[^/]+)(\/.*)$/.exec(p);
    if (m) {
      if (req.headers.authorization !== `Bearer ${MOCK_GITHUB_TOKEN}`) return send(res, 401, { message: "Bad credentials" });
      const u = m[2];
      if (req.method === "GET" && /^\/git\/ref\/heads\/[^/]+$/.test(u)) return send(res, 200, { ref: `refs/${u.slice(9)}`, object: { sha: gh.head, type: "commit" } });
      if (req.method === "GET" && u.startsWith("/git/commits/")) { const sha = u.split("/").pop(); const c = gh.commits.get(sha); return c ? send(res, 200, { sha, message: c.message, html_url: `https://github.com/${m[1]}/commit/${sha}`, tree: { sha: c.tree }, parents: c.parents.map((s) => ({ sha: s })) }) : send(res, 404, { message: "Not Found" }); }
      if (req.method === "GET" && u.startsWith("/git/trees/")) { const t = gh.trees.get(u.split("/").pop()); return t ? send(res, 200, { tree: [...t.keys()].map((path) => ({ path, type: "blob" })), truncated: false }) : send(res, 404, { message: "Not Found" }); }
      if (req.method === "GET" && u.startsWith("/contents/")) {
        const path = decodeURIComponent(u.slice(10)); const ref = url.searchParams.get("ref") ?? gh.head;
        const c = gh.commits.get(ref); const v = c ? content(c.tree, path) : undefined;
        return v === undefined ? send(res, 404, { message: "Not Found" }) : send(res, 200, { type: "file", encoding: "base64", path, content: Buffer.from(v).toString("base64") });
      }
      if (req.method === "GET" && u.startsWith("/compare/")) {
        const [a, b] = u.slice(9).split("...");
        const ta = gh.trees.get(gh.commits.get(a)?.tree), tb = gh.trees.get(gh.commits.get(b)?.tree);
        if (!ta || !tb) return send(res, 404, { message: "Not Found" });
        const files = [...new Set([...ta.keys(), ...tb.keys()])].filter((k) => ta.get(k) !== tb.get(k)).map((filename) => ({ filename }));
        return send(res, 200, { files });
      }
      if (req.method === "POST" && u === "/git/trees") {
        const t = new Map(gh.trees.get(body.base_tree));
        for (const e of body.tree) { if (e.sha === null) t.delete(e.path); else t.set(e.path, e.content); }
        const sha = newSha("t"); gh.trees.set(sha, t); return send(res, 201, { sha });
      }
      if (req.method === "POST" && u === "/git/commits") {
        const sha = newSha("c"); gh.commits.set(sha, { tree: body.tree, parents: body.parents, message: body.message });
        return send(res, 201, { sha, html_url: `https://github.com/${m[1]}/commit/${sha}` });
      }
      if (req.method === "PATCH" && /^\/git\/refs\/heads\/[^/]+$/.test(u)) {
        const c = gh.commits.get(body.sha);
        if (!c) return send(res, 422, { message: "Object does not exist" });
        if (!body.force && c.parents[0] !== gh.head) return send(res, 422, { message: "Update is not a fast forward" });
        gh.head = body.sha;
        if (gh.applyThenStatus) { const status = gh.applyThenStatus; gh.applyThenStatus = null; return send(res, status, { message: "Server Error" }); }
        return send(res, 200, { object: { sha: gh.head } });
      }
      return send(res, 404, { message: "Not Found" });
    }
    send(res, 404, { error: "mock: no route", path: p });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  /** Tests only: sign an access token with chosen claims (expired, wrong issuer, …). */
  async function signToken(email, { expIn = 3600, issuer = `${base}/auth/v1`, audience = "authenticated", key = privateKey, kid = jwk.kid, authAgeSec = 0, amrAgeSec = authAgeSec } = {}) {
    const u = MOCK_USERS[email]; const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ email, role: "authenticated", amr: [{ method: "password", timestamp: now - amrAgeSec }], app_metadata: u.app_metadata, user_metadata: u.user_metadata })
      .setProtectedHeader({ alg: "ES256", kid }).setSubject(u.id).setIssuer(issuer).setAudience(audience)
      .setIssuedAt(now - 7200).setExpirationTime(now + expIn).sign(key);
  }
  return { url: base, close: () => new Promise((r) => server.close(() => r())), anthropicRequests, anthropicHeaders, gh, signToken, issueSession };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = await startMocks(Number(process.argv[2] ?? 54321));
  console.log(`mock upstreams on ${m.url} (Supabase auth, Claude, GitHub, Open-Meteo)`);
}
