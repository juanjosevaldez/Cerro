# ADR 0002: Supabase Auth for the Agent Console (decision D7)

- **Status:** Accepted (project-lead decision D7, 2026-12-01).
- **Date:** 2026-12-01
- **Serves:** D7; keeps D1 (no own server) and D4 (Free plan: 2 rate-limit rules).
- **Review history:** 2026-12-01 architect review: accepted with amendments (verification status updated from the security-engineer's sourced note, EdDSA flagged, availability coupling and site-wide CSP recorded).

## Context
- `docs/04` §4.5 specified a password gate: a scrypt hash plus an HMAC session cookie.
- The project lead chose Supabase sign-in instead (D7): email + password and "Continue with Google".
- Access is limited to users with the `super_admin` role.

## Decision
- **Browser:** `@supabase/supabase-js` (PKCE for Google), loaded only on `/console/`. The access token goes to `/api/*` as `Authorization: Bearer`.
- **Functions:** `netlify/lib/auth.ts` → `requireAdmin(req)` verifies every request.
  - Asymmetric tokens are verified locally with `jose`:
    - Key set: `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.
    - Issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`.
    - Algorithms are pinned. The JWKS is cached per warm instance.
  - Legacy HS256 tokens are checked by calling `GET <SUPABASE_URL>/auth/v1/user`, because we hold no JWT secret.
  - Authorization: `app_metadata.role === "super_admin"`. `user_metadata` is never used.
- **Configuration:** `SUPABASE_URL` and `SUPABASE_ANON_KEY` are public. No service-role key and no JWT secret.
- **CSP:** `connect-src` gets the Supabase origin. `scripts/postbuild.mjs` generates it into `dist/_headers` from `SUPABASE_URL` and requires https on Netlify.
- **Rate limits** (Free plan, 2 rules):
  - `/api/agents/chat`: 20 per 60 s.
  - `/api/proposals/:id/approve`: 10 per 60 s.
  - Both aggregate by IP and domain. Login rate limiting is Supabase's.

## Alternatives considered
- **Keep the password gate.** No Google sign-in, one shared secret, and we handle brute force ourselves.
- **Netlify Identity or the site password.** Identity is deprecated in favour of external providers. The site password needs a paid plan (D4).
- **Supabase with a service-role key to read roles.** Unnecessary, because the role is in the signed token. It would also put a highly privileged secret in Netlify.

## Consequences
- D1 holds: Supabase is a hosted auth service, not our server. It is the only third-party host the browser contacts besides Open-Meteo.
- **Availability coupling.** If Supabase Auth is down, the console is down. Beach Day itself is unaffected: the main page never loads supabase-js. HS256 projects add one Supabase round trip to every console request (latency and a second failure point). Moving the Supabase project to asymmetric signing keys removes that round trip.
- **CSP is site-wide.** The Supabase origin is in `connect-src` for every static page, not only `/console/`. Accepted to keep one CSP; the main page has no code that uses it.
- supabase-js stores the session in `localStorage`, so XSS could read it. Mitigations: strict CSP, `textContent`-only rendering and the lint gate. Security review: `security-engineer`.
- A role change takes effect when the user's token refreshes (sign out and in).
- **Verification status:**
  - JWKS path, issuer, audience, the HS256 `/auth/v1/user` fallback and the claim meanings are now **verified** in `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md` (Supabase docs, read 2026-12-01).
  - Still open: those docs list only HS256, ES256 and RS256, yet `auth.ts` also accepts `EdDSA`. That is harmless while the JWKS holds no Ed25519 key, but it is unverified; `security-engineer` decides whether to drop it.
- Tests run the real verification code against a local mock that serves a JWKS and signs ES256 tokens. No auth bypass exists. Test mode only allows http mocks and the in-memory store, and is refused on Netlify.
