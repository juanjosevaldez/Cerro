# Console authentication (D7): pointer

Source: `docs/decisions.md` D7 and `docs/adr/0002-supabase-auth-for-console.md`; verified Supabase facts in `knowledge/security-engineer/docs/supabase-auth-jwt-verification.md` (Supabase docs: https://supabase.com/docs/guides/auth/jwts, read 2026-12-01).

- There is no password gate, `/api/auth/login`, `CONSOLE_PASSWORD_HASH` or `SESSION_SECRET` any more.
- Every console function verifies the Supabase access token (`Authorization: Bearer`) with `jose` against the project JWKS (issuer `<SUPABASE_URL>/auth/v1`, audience `authenticated`), or via `GET /auth/v1/user` for HS256 projects.
- Authorize only with `app_metadata.role === "super_admin"`. Never read `user_metadata`; the top-level `role` claim is always `authenticated`.
- Approve (D3) needs a recent sign-in (15 minutes); record the approver's `sub` in the audit store.
- Do not change `netlify/lib/auth.ts` rules without `security-engineer` review.
