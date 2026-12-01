# Netlify Functions: configuration and limits

Sources (read 2026-12-01):
- Configuration (default values table): https://docs.netlify.com/build/functions/configuration
- Get started: https://docs.netlify.com/build/functions/get-started/
- API reference: https://docs.netlify.com/build/functions/api
- Usage and billing: https://docs.netlify.com/build/functions/usage-and-billing

## Defaults table (quoted)
| Setting | Default | Configurable? |
|---|---|---|
| Region | `cmh` (US East, Ohio) | Yes |
| Memory | 1024 MB | Yes (up to 4096 MB on credit-based Pro/Enterprise) |
| Synchronous execution limit | **60 seconds** | No |
| Scheduled execution limit | **30 seconds** | No |
| Background execution limit | **15 minutes** | No |
| Buffered request/response payload | **6 MB** | No |
| Streamed response payload | **20 MB** | No |
| Background request/response payload | **256 KB** | No |

## Files and handler
- Directory `netlify/functions/`: `hello.mts`, or `hello/hello.mts`, or `hello/index.mts`.
- Modern handler:
```ts
import type { Config, Context } from "@netlify/functions"
export default async (req: Request, context: Context) => {
  return new Response("Hello, world!")
}
export const config: Config = { path: "/hello" }
```
- Routing: "By default, every function is available at `https://<YOUR DOMAIN>/.netlify/functions/<FUNCTION NAME>`." "When you set a custom `path`, the function is only available at that path — not at the default `/.netlify/functions/<name>` URL."
- `config` options: `path` (string or array, must start with `/`), `method` (limit HTTP methods), `preferStatic`, `rateLimit`, `region`, `background`.
- `context`: `ip`, `geo` (city, country, subdivision, timezone…), `requestId`, `waitUntil()` ("extend the function's execution until the given Promise it completed, without blocking the response"; still bounded by the execution limit; billed for the full duration).
