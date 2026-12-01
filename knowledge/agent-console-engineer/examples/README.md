# Examples for `agent-console-engineer`

Run all of them from `knowledge/`: `npm install && node run-examples.mjs agent-console-engineer`.
Files ending in `.run.ts` / `.run.mjs` are executable and exit non-zero on failure; `.md` examples are worked documents.

| File | What it shows |
|---|---|
| `01-stream-chat-to-browser-sse.run.ts` | Official SDK streaming against a mock that sends the documented SSE flow (with `ping` and an unknown event); re-emits only text to the browser. |
| `02-tool-loop-propose-change.run.ts` | Manual tool loop: denied path returns `is_error`, allowed proposal is stored as pending, results in one user message, `tool_choice: auto`. |
| `03-github-atomic-commit.run.ts` | Approve → trees → commits → refs (fast-forward only) against a mock GitHub; stale detection; delete via `sha: null`. |
| `mock-server.ts` | Local stand-in for api.anthropic.com / api.github.com (no tokens spent). |

**Last verified:** 2026-12-01, Node 22.23, Chromium via the pre-installed Playwright; all runnable examples in this folder passed (`node run-examples.mjs agent-console-engineer`).
