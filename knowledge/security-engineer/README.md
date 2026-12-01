# Knowledge: `security-engineer`

Read this folder before answering (see the agent's **Before you answer** section). Prefer it over memory; if it conflicts with `docs/decisions.md`, the decisions win and you should flag the conflict.

## docs/ (reference notes from official documentation)
- [`github-fine-grained-tokens.md`](docs/github-fine-grained-tokens.md) — GitHub fine-grained personal access tokens
- [`owasp-csp.md`](docs/owasp-csp.md) — OWASP: Content Security Policy
- [`owasp-csrf.md`](docs/owasp-csrf.md) — OWASP: CSRF prevention
- [`owasp-llm01-prompt-injection.md`](docs/owasp-llm01-prompt-injection.md) — OWASP LLM01:2025 Prompt Injection
- [`owasp-password-storage.md`](docs/owasp-password-storage.md) — OWASP: password storage
- [`owasp-session-management.md`](docs/owasp-session-management.md) — OWASP: session management
- [`supabase-auth-jwt-verification.md`](docs/supabase-auth-jwt-verification.md) — Supabase Auth: JWKS, jose verification, claims, `super_admin` rule (D7)
- [`vite-env-exposure.md`](docs/vite-env-exposure.md) — Vite: which environment variables reach the browser

## examples/ (worked examples)
See [examples/README.md](examples/README.md).

## Sources cited in docs/
- https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/signing-keys
- https://vite.dev/guide/env-and-mode
