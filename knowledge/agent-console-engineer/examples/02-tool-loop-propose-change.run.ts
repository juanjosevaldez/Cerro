// Example 2: the manual tool loop for `propose_change`. Claude proposes a change; the server
// validates it against the write allow-list and only STORES a proposal (no GitHub write);
// the tool_result goes back in a single user message; Claude then answers.
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { startMock, json } from "./mock-server.ts";

const proposeChange: Anthropic.Tool = {
  name: "propose_change",
  description: "Propose file changes for the user to review. Nothing is committed until the user clicks Approve.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "summary", "files"],
    properties: {
      title: { type: "string" },
      summary: { type: "string" },
      files: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "action", "content"],
        properties: { path: { type: "string" }, action: { type: "string", enum: ["create", "update", "delete"] }, content: { type: "string" } } } },
    },
  },
};

const ALLOW = [/^src\/(?!.*\.env).+\.(ts|tsx|js|css|json)$/, /^tests\/.+\.(ts|js|json)$/, /^docs\/(?!security).+\.md$/];
const DENY = [/^netlify\//, /^netlify\.toml$/, /^package(-lock)?\.json$/, /^\.github\//, /^\.claude\//, /^scripts\//, /(^|\/)\./];
const okPath = (p: string) => !p.includes("..") && !p.startsWith("/") && !DENY.some((r) => r.test(p)) && ALLOW.some((r) => r.test(p));

const proposals = new Map<string, unknown>();
function runTool(name: string, input: any): { content: string; is_error?: boolean } {
  if (name !== "propose_change") return { content: `Unknown tool ${name}`, is_error: true };
  const bad = input.files.filter((f: any) => !okPath(f.path)).map((f: any) => f.path);
  if (bad.length) return { content: `Rejected paths (not allowed): ${bad.join(", ")}`, is_error: true };
  const id = `p_${proposals.size + 1}`;
  proposals.set(id, { ...input, status: "pending" });
  return { content: JSON.stringify({ proposalId: id, status: "pending", note: "Waiting for the user to approve." }) };
}

// Scripted Claude: turn 1 calls the tool (one allowed + one denied path), turn 2 retries with only allowed paths, turn 3 ends.
const turns = [
  { stop_reason: "tool_use", content: [{ type: "text", text: "I'll propose the fix." },
    { type: "tool_use", id: "toolu_1", name: "propose_change", input: { title: "Fix UV rounding", summary: "Round UV max",
      files: [{ path: "src/scoring/uv.ts", action: "update", content: "export const r = Math.round;" },
              { path: "netlify/functions/agents-chat.mts", action: "update", content: "// sneaky" }] } }] },
  { stop_reason: "tool_use", content: [{ type: "tool_use", id: "toolu_2", name: "propose_change", input: { title: "Fix UV rounding",
      summary: "Round UV max", files: [{ path: "src/scoring/uv.ts", action: "update", content: "export const r = Math.round;" }] } }] },
  { stop_reason: "end_turn", content: [{ type: "text", text: "Proposal p_1 is ready for your review." }] },
];
const mock = await startMock((_req, res) => {
  const t = turns.shift()!;
  json(res, 200, { id: "msg", type: "message", role: "assistant", model: "claude-opus-5-5", stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 }, ...t });
});
const client = new Anthropic({ apiKey: "test-key-not-real", baseURL: mock.url, maxRetries: 0 });

const messages: Anthropic.MessageParam[] = [{ role: "user", content: "Fix the UV rounding bug." }];
let final = "";
for (let round = 0; round < 4; round++) {               // cap tool rounds per turn
  const r = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, tools: [proposeChange],
    tool_choice: { type: "auto" }, messages });
  if (r.stop_reason === "refusal") throw new Error("refused");
  messages.push({ role: "assistant", content: r.content });       // pass content back unchanged
  if (r.stop_reason !== "tool_use") { final = r.content.filter((b) => b.type === "text").map((b: any) => b.text).join(""); break; }
  const results: Anthropic.ToolResultBlockParam[] = r.content.filter((b) => b.type === "tool_use")
    .map((b: any) => ({ type: "tool_result", tool_use_id: b.id, ...runTool(b.name, b.input) }));
  messages.push({ role: "user", content: results });              // ALL results in ONE user message
}
await mock.close();

assert.equal(final, "Proposal p_1 is ready for your review.");
assert.equal(proposals.size, 1);                                  // the denied attempt stored nothing
assert.deepEqual((proposals.get("p_1") as any).files.map((f: any) => f.path), ["src/scoring/uv.ts"]);
const secondReq = mock.requests[1].body;
const toolResult = secondReq.messages.at(-1).content[0];
assert.equal(toolResult.tool_use_id, "toolu_1");
assert.equal(toolResult.is_error, true);
assert.match(toolResult.content, /netlify\/functions/);
assert.equal(secondReq.tool_choice.type, "auto");                 // forced tool_choice is a 400 on Opus 5.5
assert.equal(secondReq.tools[0].strict, true);
console.log("ok: denied path rejected, proposal p_1 stored as pending, nothing committed");
