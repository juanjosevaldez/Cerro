---
name: netlify-functions-runtime
description: "Runtime patterns for Beach Day's Netlify Functions: modern handler, time and payload limits, streaming SSE, background jobs, retries, idempotency and waitUntil. Use when writing or reviewing any function, especially long-running agent work."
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
  - Abort the upstream Claude call at about 50 s, persist partial state, and send a `continue` event so the client resumes.
  - Cap tool rounds at about 4.
- **Long jobs (background):**
  - The sync `/api/jobs/start` writes `jobs/{id}` (queued) to Blobs.
  - It then POSTs `{ jobId }` to the background function with a `JOB_RUNNER_SECRET` header, which the background function checks.
  - The background function loads the job, sets `running` plus `attempt`, appends progress events, and stores the result. Self-imposed budget ~13 min.
  - Idempotent: if the status is already `done` or `failed`, exit.
- Clients poll `GET /api/jobs/{id}` every 2–3 s.
- `context.waitUntil()` for audit logs after responding.
- Never log secrets or full prompts. Log the request ID, agent, token counts and duration.
- The older Lambda-compatibility docs say streaming is limited to 10 s. Use the modern API and verify 60 s on the first deploy.
