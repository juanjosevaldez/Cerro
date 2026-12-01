---
name: netlify-blobs
description: "Netlify Blobs usage for Beach Day: store layout, strong consistency, conditional writes, key design and limits. Use when reading or writing rate-limit counters, proposals or audit entries."
user-invocable: false
---

# Netlify Blobs

Package `@netlify/blobs`. Use `getStore({ name, consistency: "strong" })` (site-wide, survives deploys). The default is eventual consistency (up to 60 s), which is wrong for state.

## Stores and keys (ADR 0004; `netlify/lib/store.ts`, closed type `StoreName = "ratelimit" | "proposals" | "audit"`)
| Store | Key | Value |
|---|---|---|
| `ratelimit` | `chats/{sub}/{day}`, `tokens/{sub}/{day}`, `spend-microusd/{day}`, `proposals/{day}` (UTC `yyyy-mm-dd`) | integer counters. Quota counters use the shared `increment()` (5 retries). Spend counters use a separate retrying increment (8 retries, 20–100 ms jitter; logs numbers only, and only on failure) |
| `proposals` | `p_{uuid}` | `{ agent, title, summary, files[] (before/after), baseCommitSha, status, createdAt, createdBy, approvingAt }`; `createdBy` = Supabase `sub` |
| `audit` | `{ISO timestamp}-{8hex}` | `{ event, id, agent?, by, sha? }`; `by` = Supabase `sub` only, **no email** |
| `sessions` | not used (ADR 0003/0004) | Supabase owns sign-in; chat history is client-side |
| `jobs` | not used (ADR 0003/0004) | background jobs are deferred |

Add a store to `StoreName` only together with an ADR update. Never open a store with `getStore` directly: use `store(name)`.

## Rules
- Status changes use compare-and-set: `getWithMetadata` → `setJSON(key, value, { onlyIfMatch: etag })`. Retry on a mismatch; never blind-overwrite. Create with `onlyIfNew`.
- Limits: key ≤ 600 bytes, metadata ≤ 2 KB, store name ≤ 64 bytes.
- No secrets, JWTs, emails or IPs in Blobs: no IPs are stored. Users are identified by the Supabase `sub` only.
- Proposals expire logically after 24 h, checked at approve time. Nothing is deleted yet (audit grows; volume is tiny). Stuck `approving` proposals: see ADR 0004 follow-up.
- Tests run against the Netlify CLI or an in-memory fake with the same interface.
