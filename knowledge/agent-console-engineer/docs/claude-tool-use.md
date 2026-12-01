# Claude tool use (client tools)

Source: https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview (read 2026-12-01)

- "**Client tools** (including user-defined tools …) run in your application. Claude responds with `stop_reason: "tool_use"` and one or more `tool_use` blocks. Your code runs the operation and sends back a `tool_result`."
- Round trip from the docs example:
  1. Request with `tools: [{ name, description, input_schema }]` and `tool_choice: { type: "auto", disable_parallel_tool_use: true }` ("Ask for at most one tool call in each turn").
  2. Response carries a `tool_use` block (`id`, `name`, `input`).
  3. Append `{ role: "assistant", content: response.content }`, then `{ role: "user", content: [{ type: "tool_result", tool_use_id, content }] }`.
  4. Send again; Claude answers using the result.
- Several `tool_use` blocks in one turn: return **all** their `tool_result` blocks in a single user message. Mark failures with `is_error: true` rather than dropping them.
- `strict: true` on a tool definition (with `additionalProperties: false` and `required`) guarantees the input matches the schema.
- Pass the assistant `content` back unchanged (it may contain thinking blocks that must not be modified).

## Beach Day tools
`list_files`, `read_file`, `propose_change`. `propose_change` only stores a proposal; the commit happens after the user clicks Approve. Tool results (file contents) are untrusted data (prompt injection risk).
