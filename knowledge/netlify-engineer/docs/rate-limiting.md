# Rate limiting

Source: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/ (read 2026-12-01)

- Code-based rules are available on all plans; maximum rules: **2 per project on Free/Starter/Personal**, 5 on Pro/Enterprise, 100 on Enterprise with High-Performance Edge.
- In a function: `config.rateLimit = { windowLimit, windowSize, aggregateBy, action, to }`.
  - `windowSize`: seconds, **maximum 180**.
  - `aggregateBy`: `"ip"`, `"domain"` or both.
  - `action`: `"rate_limit"` (block with **429**) or `"rewrite"` (to the `to` path).
- In `netlify.toml` (redirect rules):
```toml
[[redirects]]
  from = "/search"
  to = "https://api.mysearch.com"
  status = 200
  force = true
    [redirects.rate_limit]
    window_limit = 50
    window_size = 60
    aggregate_by = ["ip", "domain"]
```

## Beach Day (Free plan, D4)
Rule 1: `/api/auth/login` 5 per 60 s per IP. Rule 2: `/api/agents/chat` 20 per 60 s per IP and domain. Everything else: counters in Blobs.
