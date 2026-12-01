---
name: netlify-functions-runtime
description: "Runtime patterns for Beach Day's Netlify Functions: modern handler, time and payload limits, streaming SSE with a continue event (background jobs deferred), retries, idempotency and waitUntil. Use when writing or reviewing any function, especially long-running agent work."
user-invocable: false
---

# Netlify Functions runtime patterns

Limits (`docs/03-architecture.md` §3.3):
- Synchronous: **60 s**.
- Streaming: **60 s**, 20 MB.
- Background: **15 min**; the client gets 202; request/response payload ≤ 256 KB; the return value is discarded; retried after 1 min and again after 2 min on error.
- Scheduled: 30 s.
- Buffered payload: 6 MB.

Patterns:
- Handler: `export default async (req: Request, context: Context) => Response` plus `export const config = { path, method }`.
- Validate method, content type and body size first; return 4xx early.
- **Chat (streaming):**
  - Return a `ReadableStream` as SSE (`text/event-stream`, `cache-control: no-store`).
  - At about 50 s the server stops the Claude call and sends a `continue` SSE event; the browser shows a Continue button and the user sends "continue". There is **no server-side partial state** (ADR 0003).
  - Cap tool rounds at about 4.
  - Each GitHub call has an 8 s timeout and passes the abort signal, so a slow GitHub can't use up the 60 s.
- **Background jobs are deferred (ADR 0003).** If they return, the pattern is: the sync start function writes a queued job to Blobs and calls the background function (15 min, 202 to the caller, idempotent on `done`/`failed`, authenticated with `JOB_RUNNER_SECRET`); clients poll. Do not build it without an ADR update.
- `context.waitUntil()` for audit logs after responding.
- Never log secrets or full prompts. Log the request ID, agent, token counts and duration.
- The older Lambda-compatibility docs say streaming is limited to 10 s. Use the modern API and verify 60 s on the first deploy.
