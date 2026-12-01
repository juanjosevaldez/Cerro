# Custom headers

Source: https://docs.netlify.com/manage/routing/headers/ (read 2026-12-01)

- `netlify.toml`: one `[[headers]]` table per rule with `for` (path) and `[headers.values]`.
```toml
[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "DENY"
```
- Or a plain-text `_headers` file saved "to the publish directory of your site"; lines starting `#` are comments.
- "Header field names are case insensitive." "Paths can contain wildcards and placeholders." `*` matches anything within a segment; `:placeholder` only at the start of a segment; they can't share a segment.
- Multi-value headers: repeated names in `_headers`, multiline strings in `netlify.toml`; collapsed into one header per HTTP/1.1.
- **"Custom headers apply only to files Netlify serves from our own backing store." "If you are … dealing with a URL handled by a function or edge function …, custom headers won't be applied to that content." "In those cases … the function should return any required headers instead."**

## Consequence for Beach Day
CSP and other security headers in `netlify.toml` cover the static app only. Every `/api/*` function must set `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` and `Referrer-Policy` itself (see example 02).
