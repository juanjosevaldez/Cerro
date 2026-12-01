// Example 1: the chat function pattern — stream from Claude with the official SDK and re-emit only
// text deltas to the browser as our own SSE. The mock server sends the documented event flow,
// including a `ping` and an unknown future event type that must be ignored.
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { startMock, sse } from "./mock-server.ts";

const msg = { id: "msg_01", type: "message", role: "assistant", model: "claude-opus-5-5", content: [],
  stop_reason: null, stop_sequence: null, usage: { input_tokens: 120, output_tokens: 1 } };
const mock = await startMock((_req, res) => sse(res, [
  { type: "message_start", message: msg },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "ping" },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Saturday looks " } },
  { type: "some_future_event", detail: "ignore me" },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "great at Delray." } },
  { type: "content_block_stop", index: 0 },
  { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } },
  { type: "message_stop" },
]));

// Server side (Netlify Function): key comes from env in production; a dummy key + local baseURL here.
const client = new Anthropic({ apiKey: "test-key-not-real", baseURL: mock.url, maxRetries: 0 });

async function chatToBrowserSSE(userText: string): Promise<{ frames: string[]; stopReason: string | null; outputTokens: number }> {
  const frames: string[] = [];
  const stream = client.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    system: [{ type: "text", text: "You are the beach-conditions-analyst agent.", cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: userText }],
  });
  stream.on("text", (delta) => frames.push(`event: text\ndata: ${JSON.stringify({ delta })}\n\n`));
  const final = await stream.finalMessage();
  frames.push(`event: done\ndata: ${JSON.stringify({ stop_reason: final.stop_reason })}\n\n`);
  return { frames, stopReason: final.stop_reason, outputTokens: final.usage.output_tokens };
}

const out = await chatToBrowserSSE("Is Saturday good at Delray?");
await mock.close();

// What the browser receives: two text frames + done. No ping, no unknown event, no raw API JSON.
assert.equal(out.frames.length, 3);
assert.equal(out.frames.map((f) => JSON.parse(f.split("data: ")[1]).delta ?? "").join(""), "Saturday looks great at Delray.");
assert.equal(out.stopReason, "end_turn");
assert.equal(out.outputTokens, 9);            // usage in message_delta is cumulative

// What was sent upstream: correct path, headers and body shape.
const req = mock.requests[0];
assert.equal(req.url, "/v1/messages");
// Observed with @anthropic-ai/sdk 1.16.0: the key is sent as a Bearer token, not x-api-key.
assert.equal(req.headers.authorization, "Bearer test-key-not-real");
assert.equal(req.headers["anthropic-version"], "2026-10-21");
assert.ok(req.headers["anthropic-version"]);
assert.equal(req.body.stream, true);
assert.equal(req.body.model, "claude-opus-5-5");
assert.deepEqual(req.body.thinking, { type: "adaptive" });
assert.equal(req.body.output_config.effort, "low");
console.log("ok: streamed", JSON.stringify(out.frames.at(-1)));
