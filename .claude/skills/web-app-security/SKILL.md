---
name: web-app-security
description: "Web security controls for Beach Day and its Agent Console: Supabase JWT verification and the super_admin check (D7), CSRF, CSP and headers, input validation and keeping secrets out of the browser. Use when building or reviewing auth, any function endpoint, headers or client code that handles user input."
user-invocable: false
---

# Web application security

## Authentication (D7: Supabase, no password gate)
- The browser sends the Supabase access token as `Authorization: Bearer`. Every console function verifies it server-side (`netlify/lib/auth.ts`) before doing anything.
- Asymmetric projects: `jose` `jwtVerify(token, createRemoteJWKSet(<SUPABASE_URL>/auth/v1/.well-known/jwks.json), { issuer: <SUPABASE_URL>/auth/v1, audience: "authenticated", algorithms: ["ES256", "RS256"], requiredClaims: ["exp", "iat", "sub"] })`. HS256 projects: ask the Auth server, `GET /auth/v1/user` with `apikey` and `Authorization: Bearer`, and require the returned `id` to equal `sub`. No other `alg` (no `none`, no `EdDSA`). Details: `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md`.
- `SUPABASE_URL` must be an https origin with no path (`netlify/lib/env.ts`); the issuer is built from it.
- Authorize with `app_metadata.role === "super_admin"` only, and the token's `role === "authenticated"`, not anonymous. Never trust `user_metadata` (users can edit it). Fail closed: any error is 401/403; a config error is 503.
- The browser gets the two Supabase values from the Vite `define` constants `__SUPABASE_URL__` and `__SUPABASE_ANON_KEY__` (`src/console/globals.d.ts`, `src/console/main.ts`), not from `import.meta.env`. `scripts/lint.mjs` fails the build on any `https://` host literal in `src/` other than the two Open-Meteo hosts (link-only `github.com` URLs are allowed).
- No service-role key. `SUPABASE_URL` and `SUPABASE_ANON_KEY` are public. No `CONSOLE_PASSWORD_HASH`, no `SESSION_SECRET`, no `/api/auth/login`.
- A role change takes effect when the token refreshes.

## Requests
- CSRF: the token is a bearer header set by JS, never a cookie, so a cross-site page can't send it; functions send no CORS headers. Keep defence in depth on every POST: `originAllowed` (reject `Sec-Fetch-Site` other than `same-origin`, require `Origin` equal to the site origin). The bearer token replaces the per-proposal CSRF token of the old cookie design.
- Approve needs a sign-in within 15 min: `requireRecentAdmin` checks the latest `amr[].timestamp` of an interactive method (password, oauth, otp, totp, magiclink, sso/saml; never `token_refresh`, never `iat`) and returns `401 { "error": "reauth_required", "maxAgeSec": 900 }`. The UI asks the user to sign in again, then retries.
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
- supabase-js session storage: the console uses `sessionStorage` (`createClient(..., { auth: { storage: window.sessionStorage } })`), so the token lives only in the console tab and the public forecast pages on the same origin can't read it. XSS in the console tab could still read it: keep the CSP strict, render text only, keep refresh-token rotation on in Supabase, and rely on the Approve step-up (a stolen token can't approve after 15 min).
- The post-build scan of `dist/` for `sk-ant-`, `github_pat_` and env values fails the build on a match.
