# OWASP: CSRF prevention

Source: OWASP Cross-Site Request Forgery Prevention Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html (read 2026-12-01)

- The synchronizer token pattern "is one of the most popular and recommended methods to mitigate CSRF."
- "The most secure implementation of the Double Submit Cookie pattern is the _Signed Double-Submit Cookie_, which explicitly ties tokens to the user's authenticated session."
- "`SameSite` is useful as a defense-in-depth control but it does not replace a proper CSRF defense in most deployments."
- Origin verification: determine the source origin (`Origin` or `Referer`) and compare it with the target origin.
- Fetch Metadata: "`Sec-Fetch-Site` — the primary signal for CSRF protection", values `same-origin`, `same-site`, `cross-site`, `none`.
- "A user-friendly defense that is particularly well suited for AJAX or API endpoints is the use of a **custom request header**."

## Beach Day layering for state-changing `/api/*` requests
1. `SameSite=Strict` session cookie (defence in depth).
2. Reject if `Sec-Fetch-Site` is present and not `same-origin`.
3. Require `Origin` equal to the site origin.
4. Require custom header `X-Requested-With: beach-day` (JSON fetch only).
5. Approve additionally needs a per-proposal token tied to the session (HMAC of sessionId + proposalId).
