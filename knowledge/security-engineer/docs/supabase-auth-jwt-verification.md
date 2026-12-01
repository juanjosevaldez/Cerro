# Supabase Auth: verifying the access token (JWT) in a function

Sources (read 2026-12-01 via the Supabase docs search):
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/signing-keys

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

## Algorithms
- `alg` is one of `HS256`, `ES256`, `RS256`.
- **HS256 (legacy shared secret):** we hold no JWT secret (D7), so do not verify locally. Ask the Auth server instead: `GET https://<project-ref>.supabase.co/auth/v1/user` with the headers `apikey: <SUPABASE_ANON_KEY>` and `Authorization: Bearer <access token>`. A 200 response means the token is valid; the body is the user (including `app_metadata`). Any other status means reject.
- Pin the algorithms you accept; never accept `none`.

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
| `amr` | array of `{ method, timestamp }`, how and when the user authenticated |

SDK route: `supabase.auth.getClaims()` verifies the token (JWKS for asymmetric keys) and returns the claims.

## Authorization rule for Beach Day
- Allow only when the verified token has `app_metadata.role === "super_admin"`. Take the role from `app_metadata` only; the top-level `role` claim is always `authenticated` and `user_metadata` can be edited by the user.
- Fail closed: missing header, bad signature, wrong `iss`/`aud`, expired token, JWKS fetch failure or missing role all give 401 (not signed in) or 403 (signed in, not `super_admin`).
- A role change shows up only in newly issued tokens, so it takes effect after the token refreshes.
- Re-authentication for Approve (session older than 15 min) can use `amr[].timestamp` or `iat` from the token.

## Not covered / unverified
- Exact `EdDSA` support: the ADR lists it, the docs read above list only HS256, ES256 and RS256.
- The `/auth/v1/user` response shape beyond "returns the user": check before relying on fields.
