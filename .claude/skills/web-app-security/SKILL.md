---
name: web-app-security
description: "Web security controls for Beach Day and its Agent Console: Supabase JWT verification and the super_admin check (D7), CSRF, CSP and headers, input validation and keeping secrets out of the browser. Use when building or reviewing auth, any function endpoint, headers or client code that handles user input."
user-invocable: false
---

# Web application security

## Authentication (D7: Supabase, no password gate)
- The browser sends the Supabase access token as `Authorization: Bearer`. Every console function verifies it server-side (`netlify/lib/auth.ts`) before doing anything.
- Asymmetric projects: `jose` `jwtVerify(token, createRemoteJWKSet(<SUPABASE_URL>/auth/v1/.well-known/jwks.json), { issuer: <SUPABASE_URL>/auth/v1, audience: "authenticated" })`. HS256 projects: ask the Auth server, `GET /auth/v1/user` with `apikey` and `Authorization: Bearer`. Details: `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md`.
- Authorize with `app_metadata.role === "super_admin"` only. Never trust `user_metadata` (users can edit it). Fail closed: any error is 401/403.
- No service-role key. `SUPABASE_URL` and `SUPABASE_ANON_KEY` are public. No `CONSOLE_PASSWORD_HASH`, no `SESSION_SECRET`, no `/api/auth/login`.
- A role change takes effect when the token refreshes.

## Requests
- CSRF: state-changing requests require `Origin` equal to the site origin, plus a per-proposal token for Approve.
- Require a fresh Supabase sign-in for Approve if the session is older than 15 min.
- The token is a bearer header, not a cookie, so classic CSRF is weaker, but keep the Origin check.
- Validate every input server-side: method, content type, size (chat ≤ 20 messages × 8 KB), and schema.
- Errors are generic to the client and detailed only in logs.

## Headers
- Strict CSP: `default-src 'self'`, `script-src 'self'` (no inline), and `connect-src` limited to self, the Open-Meteo hosts and the Supabase project host (from `SUPABASE_URL`, generated into `dist/_headers`).
- `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin` referrer policy, and a minimal `Permissions-Policy`.

Netlify does not apply `netlify.toml` headers to function responses, so every `/api/*` function returns its own security headers (see `knowledge/netlify-engineer/examples/02-function-with-own-headers.run.ts`).

## Rendering
Agent and model output is untrusted: sanitise markdown (DOMPurify) and never inject raw HTML.

## Secrets
- Never in client code. No `VITE_` prefix on secrets.
- supabase-js keeps the session in `localStorage`, so XSS could read it: keep the CSP strict and render text only.
- The post-build scan of `dist/` for `sk-ant-`, `github_pat_` and env values fails the build on a match.
