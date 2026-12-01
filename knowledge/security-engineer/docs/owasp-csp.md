# OWASP: Content Security Policy

Source: OWASP Content Security Policy Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html (read 2026-12-01)

- "Using a header is the preferred way and supports the full CSP feature set. Send it in all HTTP responses, not just the index page."
- A `<meta http-equiv>` CSP cannot use framing protections (`frame-ancestors`), sandboxing or reporting.
- "`default-src` is a fallback directive for the other fetch directives."
- "`connect-src` provides control over fetch requests, XHR, eventsource, beacon and websockets connections."
- "`frame-ancestors` restricts the URLs that can embed the requested resource…" It "doesn't fallback to the `default-src` directive" and makes `X-Frame-Options` obsolete.
- "`base-uri` specifies the possible URLs that the `<base>` element can use."
- Roll out with `Content-Security-Policy-Report-Only` first; both headers can be used together.

## Beach Day policy
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.open-meteo.com https://marine-api.open-meteo.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`

Note from Netlify's docs: custom headers from `netlify.toml` do **not** apply to function responses, so every function must set its own security headers (see the netlify-engineer knowledge).
