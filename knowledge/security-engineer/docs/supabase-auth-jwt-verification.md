# Supabase Auth: verifying the access token (JWT) in a function

Sources (read 2026-12-01 via the Supabase docs search):
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/signing-keys
- https://supabase.com/docs/guides/auth/jwt-fields (JWT Claims Reference: `amr`)

Context: decision D7 (Supabase sign-in replaces the password gate) and `docs/adr/0002-supabase-auth-for-console.md`. The ADR's JWKS/issuer details were written from memory; this note is the verified version.

## JWKS endpoint
- `GET https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` returns the project's **asymmetric public keys only**.
- "This endpoint does not return any keys if you are not using asymmetric JWT signing keys." An empty key set means the project still uses the legacy HS256 secret (see below).

## Verify with jose (asymmetric projects)
```ts
import { createRemoteJWKSet, jwtVerify } from "jose";

const base = "https://<project-ref>.supabase.co/auth/v1";
const jwks = createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`)); // create once per module, it caches
const { payload } = await jwtVerify(token, jwks, { issuer: base, audience: "authenticated" });
```
Then check `payload.app_metadata?.role === "super_admin"` (see "Authorization" below).

What `netlify/lib/auth.ts` adds on top of the docs' minimum (reviewed by Vera, 2026-12-01):
- `algorithms: ["ES256", "RS256"]` pinned, and `requiredClaims: ["exp", "iat", "sub"]`: jose only checks `exp` when it is present, so require it.
- `clockTolerance: 30` s; JWKS cached 10 min in the warm function, refetch at most every 30 s (an unknown `kid` after key rotation triggers one), 5 s fetch timeout.
- Also refuse `role !== "authenticated"` (e.g. `anon`, `service_role`) and `is_anonymous === true`.

## Algorithms
- `alg` is one of `HS256`, `ES256`, `RS256`. We accept nothing else (no `EdDSA`: not in the docs cited above; no `none`).
- **HS256 (legacy shared secret):** we hold no JWT secret (D7), so do not verify locally. Ask the Auth server instead: `GET https://<project-ref>.supabase.co/auth/v1/user` with the headers `apikey: <SUPABASE_ANON_KEY>` (the publishable key) and `Authorization: Bearer <access token>`. A 200 response means the token is valid; the body is the user (including `app_metadata`). Any other status means reject.
  - `auth.ts` then requires the returned `id` to equal the token's `sub`, takes `app_metadata` from the server's record (so a demotion applies at once on this path), and reads `iss`, `aud`, `role`, `amr` from the now-validated token. Expired tokens are refused before the call; the call has a 5 s timeout.

## Access token claims
| Claim | Value or meaning |
|---|---|
| `aud` | `"authenticated"` |
| `iss` | `https://<project-ref>.supabase.co/auth/v1` |
| `sub` | user id (UUID) |
| `email` | user's email |
| `app_metadata` | set by the server side only (e.g. `role`, provider) |
| `user_metadata` | **user-editable**: never use for authorization |
| `role` | `"authenticated"` for every signed-in user. This is the Postgres role, **not** our `super_admin` |
| `aal` | authentication assurance level |
| `amr` | optional array of `{ method: string, timestamp: number }` (Unix **seconds**, same scale as `iat`). Methods: oauth, password, otp, totp, recovery, invite, sso/saml, magiclink, email/signup, email_change, token_refresh, anonymous |

SDK route: `supabase.auth.getClaims()` verifies the token (JWKS for asymmetric keys) and returns the claims.

## Authorization rule for Beach Day
- Allow only when the verified token has `app_metadata.role === "super_admin"`. Take the role from `app_metadata` only; the top-level `role` claim is always `authenticated` and `user_metadata` can be edited by the user.
- Fail closed: missing header, bad signature, wrong `iss`/`aud`, expired token, JWKS fetch failure or missing role all give 401 (not signed in) or 403 (signed in, not `super_admin`).
- A role change shows up only in newly issued tokens, so on the JWKS path it takes effect after the token refreshes (default access-token lifetime 1 h). On the HS256 path it is immediate.
- Re-authentication for Approve: use the latest `amr[].timestamp` of an **interactive** method only (password, oauth, otp, totp, magiclink, sso/saml) and fail closed if there is none. Ignore `token_refresh` (a refresh must not reset the clock), anonymous, invite, email/signup, email_change and recovery. **Never use `iat`**: it is reset on every token refresh, so a stolen refresh token would pass an `iat` check. `requireRecentAdmin` refuses with `401 { "error": "reauth_required", "maxAgeSec": 900 }` and `WWW-Authenticate: Bearer error="insufficient_user_authentication", max_age=900` (the RFC 9470 step-up form).

## Not covered / unverified
- `EdDSA`: resolved by not accepting it (the docs above list only HS256, ES256, RS256). Add it only with a source.
- `/auth/v1/user` body: `auth.ts` relies only on `id`, `email` and `app_metadata` (the GoTrue user object); anything else is unused. Not re-read from the docs (supabase.com unreachable from the agent sandbox on 2026-12-01).
- Units are verified (seconds, jwt-fields page). **Unverified:** whether a refresh appends a `token_refresh` entry or keeps the original entries; the docs don't say. Excluding `token_refresh` is safe either way.
