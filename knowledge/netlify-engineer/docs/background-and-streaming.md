# Background and streaming functions

Sources (read 2026-12-01):
- Background functions: https://docs.netlify.com/build/functions/background-functions/
- API reference (streaming): https://docs.netlify.com/build/functions/api
- Lambda compatibility (older API): https://docs.netlify.com/build/functions/lambda-compatibility/

## Background
- Create with `config.background: true`, or a `-background` file-name suffix.
- Available on credit-based plans "including Free, Personal, and Pro and on Enterprise plans".
- "15 minute execution limit."
- The client gets an immediate **202**; "The handler's return value is discarded."
- Retries: "If function invocation returns an error, a retry happens after one minute. If it fails again, another retry happens two minutes later." → handlers must be idempotent.
- Results go elsewhere (for us: Netlify Blobs), never back to the caller.
```ts
export default async (req: Request) => { /* long work; client already got 202 */ }
export const config: Config = { background: true, path: "/process" }
```

## Streaming
- "To stream a response, return a `ReadableStream` as the `body` of the `Response`."
- "Streaming functions have a 60-second execution limit and a 20 MB response size limit."
- Passing an upstream streaming body straight through is allowed: `return new Response(res.body, { headers: { "content-type": "text/event-stream" } })`.
- The older Lambda-compatibility page still says "10 second execution limit" for streaming via the `stream()` wrapper, and that background, scheduled and on-demand-builder functions can't stream. Use the modern API; verify the 60 s limit on the first deploy.
