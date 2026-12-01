---
name: netlify-blobs
description: "Netlify Blobs usage for Beach Day: store layout, strong consistency, conditional writes, key design and limits. Use when reading or writing sessions, rate-limit counters, jobs, proposals or audit entries."
user-invocable: false
---

# Netlify Blobs

Package `@netlify/blobs`. Use `getStore({ name, consistency: "strong" })` (site-wide, survives deploys). The default is eventual consistency (up to 60 s), which is wrong for state.

## Stores and keys
| Store | Key | Value |
|---|---|---|
| `sessions` | `s/{sessionId}` | `{ createdAt, expiresAt, ipHash }` |
| `ratelimit` | `{scope}/{yyyy-mm-dd}/{subject}` | counters, token and USD totals |
| `jobs` | `j/{jobId}` | `{ status, attempt, input, events[], result }` |
| `proposals` | `p/{proposalId}` | `{ agent, title, files[], baseCommitSha, status, createdAt, sessionId }` |
| `audit` | `a/{yyyy-mm-dd}/{ts}-{id}` | append-only log of logins, approvals and commits |

## Rules
- Status changes use compare-and-set: `getWithMetadata` → `setJSON(key, value, { onlyIfMatch: etag })`. Retry on a mismatch; never blind-overwrite. Create with `onlyIfNew`.
- Limits: key ≤ 600 bytes, metadata ≤ 2 KB, store name ≤ 64 bytes.
- No secrets or raw tokens in Blobs. Hash IPs.
- Proposals expire after 24 h; jobs after 7 days. Clean up lazily on read.
- Tests run against the Netlify CLI or an in-memory fake with the same interface.
