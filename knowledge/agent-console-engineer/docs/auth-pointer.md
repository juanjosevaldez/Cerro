# Console authentication (D7): pointer

Source: `docs/decisions.md` D7 and `docs/adr/0002-supabase-auth-for-console.md`; verified Supabase facts in `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md` (Supabase docs: https://supabase.com/docs/guides/auth/jwts, read 2026-12-01). Checked against `netlify/lib/auth.ts` and the console functions on 2026-12-01.

- There is no password gate, `/api/auth/login`, `CONSOLE_PASSWORD_HASH` or `SESSION_SECRET` any more.
- Every console function calls `requireAdmin(req)` from `netlify/lib/auth.ts` first and returns the `Response` it gives back on failure (401 no or bad token, 403 `not_admin`, 503 not configured). On success it gets `{ userId, email, authTime }`; `userId` is the token `sub`.
- `requireAdmin` reads `Authorization: Bearer <Supabase access token>`. ES256/RS256 tokens are verified with `jose` against `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` (issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`, required `exp`, `iat`, `sub`). HS256 tokens are checked with `GET /auth/v1/user`. Any other `alg` is refused.
- Authorize only with `app_metadata.role === "super_admin"`. Never read `user_metadata`; the top-level `role` claim must be `authenticated`, and anonymous users are refused.
- Approve (D3) uses `requireRecentAdmin(req)`: the most recent sign-in in the token's `amr[].timestamp` must be within 15 minutes (`APPROVE_MAX_AUTH_AGE_SEC`), otherwise 401 `{ error: "reauth_required" }`. The other console functions use plain `requireAdmin`.
- Audit entries record the approver as `by: admin.userId` (the `sub`) only, never the email. Proposals store `createdBy` as the `sub` too. The email is only returned to the signed-in browser by `GET /api/agents`.
- Do not change `netlify/lib/auth.ts` rules without `security-engineer` review.
