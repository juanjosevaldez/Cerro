// Example 2: a modern Netlify Function (Request -> Response) that sets its OWN security headers,
// because netlify.toml headers are not applied to function responses. Invoked here with a plain Request.
import assert from "node:assert/strict";

type Context = { ip: string; requestId: string; waitUntil(p: Promise<unknown>): void };   // subset of @netlify/functions Context

const API_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: API_HEADERS });

// netlify/functions/agents.mts
const handler = async (req: Request, context: Context) => {
  if (req.method !== "GET") return reply(405, { error: "method not allowed" });
  const audit: string[] = [];
  context.waitUntil(Promise.resolve().then(() => audit.push(`list agents ${context.requestId}`)));   // after responding
  return reply(200, { agents: [{ name: "orchestrator", model: "opus" }], requestId: context.requestId });
};
export default handler;
export const config = {
  path: "/api/agents",
  method: "GET",
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },   // windowSize max 180 s
};

// --- invoke it like Netlify would ---
const pending: Promise<unknown>[] = [];
const ctx: Context = { ip: "203.0.113.7", requestId: "01FDWR77JMF2DA1CHF5YA6H07C", waitUntil: (p) => void pending.push(p) };
const ok = await handler(new Request("https://x/api/agents"), ctx);
assert.equal(ok.status, 200);
assert.equal(ok.headers.get("cache-control"), "no-store");
assert.match(ok.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
assert.equal((await ok.json()).agents[0].name, "orchestrator");
await Promise.all(pending);
const bad = await handler(new Request("https://x/api/agents", { method: "POST" }), ctx);
assert.equal(bad.status, 405);
assert.ok(config.path.startsWith("/") && config.rateLimit.windowSize <= 180);
console.log("ok: function sets its own security headers; 405 on wrong method");
