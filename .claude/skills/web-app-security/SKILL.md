---
name: web-app-security
description: "Web security controls for Beach Day and its Agent Console: password gate, session cookies, CSRF, CSP and headers, input validation and keeping secrets out of the browser. Use when building or reviewing auth, any function endpoint, headers or client code that handles user input."
user-invocable: false
---

# Web application security

## Password gate
- `CONSOLE_PASSWORD_HASH` holds an scrypt hash (N=2^17, r=8, p=1 per OWASP; salt and parameters in the string). Compare with `crypto.timingSafeEqual`.
- Node's default `maxmem` (32 MiB) rejects these parameters; pass `maxmem: 256 * 1024 * 1024`.
- Login is rate-limited by a Netlify rule (5 per 60 s per IP) plus a lockout counter in Blobs with exponential backoff.

## Session
- Cookie: `session=<id>.<exp>.<hmac>` signed with `SESSION_SECRET`.
- Attributes: `HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=28800`.
- The server-side record lives in Blobs; logout deletes it.

## Requests
- CSRF: state-changing requests require `Origin` equal to the site origin, plus a per-proposal token for Approve.
- Require re-authentication for Approve if the session is older than 15 min.
- Validate every input server-side: method, content type, size (chat ≤ 20 messages × 8 KB), and schema.
- Errors are generic to the client and detailed only in logs.

## Headers
- Strict CSP: `default-src 'self'`, `script-src 'self'` (no inline), and `connect-src` limited to self and the Open-Meteo hosts.
- `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin` referrer policy, and a minimal `Permissions-Policy`.

Netlify does not apply `netlify.toml` headers to function responses, so every `/api/*` function returns its own security headers (see `knowledge/netlify-engineer/examples/02-function-with-own-headers.run.ts`).

## Rendering
Agent and model output is untrusted: sanitise markdown (DOMPurify) and never inject raw HTML.

## Secrets
- Never in client code. No `VITE_` prefix on secrets.
- The post-build scan of `dist/` for `sk-ant-`, `github_pat_` and env values fails the build on a match.
