# ADR 0002: Supabase Auth for the Agent Console (decision D7)

## Context
docs/04 §4.5 specified a password gate (scrypt hash + HMAC session cookie). The project lead decided on Supabase sign-in instead: email + password and "Continue with Google", restricted to users with the `super_admin` role.

## Decision
- Browser: `@supabase/supabase-js` (PKCE for Google). The access token is sent as `Authorization: Bearer` to `/api/*`.
- Functions: `netlify/lib/auth.ts` verifies every request. Asymmetric tokens are verified locally with `jose` against `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` (issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`, algorithms ES256/RS256/EdDSA). Legacy HS256 tokens are checked by calling `GET <SUPABASE_URL>/auth/v1/user` (we hold no JWT secret). Authorization: `app_metadata.role === "super_admin"`; `user_metadata` is never used.
- Configuration: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (public). No service-role key.
- CSP: `connect-src` gets the Supabase origin, generated at build into `dist/_headers` from `SUPABASE_URL`.
- Rate limits (Free plan, 2 rules): `/api/agents/chat` and `/api/proposals/:id/approve`. Login rate limiting is Supabase's.

## Alternatives
- Keep the password gate: no Google sign-in, one shared secret, our own brute-force handling.
- Netlify Identity / site password: Identity is deprecated in favour of external providers; site password needs a paid plan (D4).
- Supabase with a service-role key to read roles: unnecessary, because the role is in the signed token.

## Consequences
- D1 holds: Supabase is a hosted auth service, not our server.
- supabase-js stores the session in `localStorage`, so XSS could read it; mitigated by the strict CSP and text-only rendering. Needs `security-engineer` review.
- A role change takes effect when the user's token refreshes (sign out and in).
- The Supabase JWKS/issuer details come from memory of Supabase's docs: the docs site was blocked from the build sandbox. **Unverified**; verify against https://supabase.com/docs/guides/auth/signing-keys before launch.
- Tests run the real verification code against a local mock that serves a JWKS and signs ES256 tokens; no auth bypass exists.

## Status
Accepted (project lead decision D7, 2026-12-01).
