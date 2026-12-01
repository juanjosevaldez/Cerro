// POST /api/agents/chat — stream one agent's answer as server-sent events.
// Netlify rate-limit rule 1 of 2 (Free plan, D4): 20 requests per 60 s per IP and domain.
import type { Config, Context } from "@netlify/functions";
import { requireAdmin } from "../lib/auth.ts";
import { errors, originAllowed, readJson, SECURITY_HEADERS } from "../lib/http.ts";
import { findAgent } from "../lib/agents-data.ts";
import { parseChatBody, runChat, sseStream } from "../lib/chat.ts";
import { checkChatQuota } from "../lib/cost.ts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return errors.methodNotAllowed();
  if (!originAllowed(req)) return errors.forbidden("bad_origin");
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  if (!process.env.ANTHROPIC_API_KEY) return errors.unavailable("Claude is not configured");

  let parsed: ReturnType<typeof parseChatBody>;
  try { parsed = parseChatBody(await readJson(req, 200_000)); } catch { return errors.badRequest(); }
  if (typeof parsed === "string") return errors.badRequest(parsed);
  const agent = findAgent(parsed.agent);
  if (!agent) return errors.notFound();

  const over = await checkChatQuota(admin.userId);
  if (over) return errors.tooMany(over);

  // ReadableStream calls start() synchronously in its constructor, so `started.run` is set when sseStream returns.
  // waitUntil keeps the function alive until runChat's finally has recorded spend, even if the browser
  // disconnects mid-stream (m3).
  const started: { run?: Promise<void> } = {};
  const body = sseStream((send) => (started.run = runChat({ agent, messages: parsed.messages, userId: admin.userId, send, signal: req.signal })));
  if (started.run) context.waitUntil?.(started.run.catch(() => undefined));
  return new Response(body, { headers: { ...SECURITY_HEADERS, "content-type": "text/event-stream; charset=utf-8", "x-accel-buffering": "no" } });
};

export const config: Config = {
  path: "/api/agents/chat",
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
