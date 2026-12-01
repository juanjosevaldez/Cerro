# Netlify Blobs

Source: https://docs.netlify.com/build/data-and-storage/netlify-blobs/ (read 2026-12-01)

- Package `@netlify/blobs`. In Functions, `siteID`, `deployID` and `token` "are automatically set for you". Functions written in Go cannot use Blobs.
- `getStore(name, { region, siteID, token })`: site-wide, persists across deploys (use this). `getDeployStore(...)`: scoped to one deploy.
- Methods:
  - `set(key, value, { metadata, onlyIfMatch, onlyIfNew })` → `{ modified, etag }`; value is string, ArrayBuffer or Blob.
  - `setJSON(key, value, { metadata, onlyIfMatch, onlyIfNew })` → `{ modified, etag }`.
  - `get(key, { consistency, type })`, `type` = `arrayBuffer | blob | json | stream | text`; `null` if missing.
  - `getWithMetadata(key, …)` → `{ data, etag, metadata }`; `getMetadata(key)` → `{ etag, metadata }` without the body.
  - `delete(key)`; `list({ directories, paginate, prefix })` → `{ blobs: [{ etag, key }], directories }`.
- Consistency: eventual by default — "Updates and deletions are guaranteed to be propagated to all edge locations within 60 seconds." Strong per store `getStore({ name, consistency: "strong" })` or per call. The Netlify CLI always uses strong consistency.
- Limits: store name ≤ 64 bytes; key ≤ 600 bytes; object ≤ 5 GB; metadata ≤ 2 KB.

## Beach Day pattern
Strong consistency for `sessions`, `ratelimit`, `jobs`, `proposals`; compare-and-set with `onlyIfMatch: etag` for status changes; `onlyIfNew` to create.
