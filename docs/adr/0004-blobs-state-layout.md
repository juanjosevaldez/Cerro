# ADR 0004: Server state in Netlify Blobs: three stores, strong consistency, compare-and-set

- **Status:** Accepted (technical) by `software-architect`, 2026-12-01. It records what `netlify/lib/store.ts` does. Changing a key format later needs a migration or a fresh store name.
- **Date:** 2026-12-01
- **Serves:** D1 (no database; state in Blobs), D4 (quotas enforced in code), D7 (no sessions store: Supabase holds sign-in)

## Context
- Blobs are eventually consistent by default: writes can take up to 60 s to appear. Strong consistency is opt-in (`knowledge/software-architect/docs/platform-constraints.md`).
- Approval must be single-use, and quota counters must not lose increments.
- Since D7, sign-in sessions belong to Supabase. Since ADR 0003, there are no jobs and no server-side chat sessions.

## Decision
- Every store is opened as `getStore({ name, consistency: "strong" })` through `store(name)` in `netlify/lib/store.ts`. Functions never call `getStore` directly.
- Every status change uses compare-and-set:
  - read with `getWithMetadata` to get the ETag;
  - write with `setJSON(..., { onlyIfMatch: etag })`;
  - create with `onlyIfNew`.
- Counters use `increment()`, which retries up to 5 times on contention.
- The store names are a closed type, `StoreName = "ratelimit" | "proposals" | "audit"`:

| Store | Key | Value | Written by |
|---|---|---|---|
| `ratelimit` | `chats/{userId}/{yyyy-mm-dd}`, `spend-microusd/{yyyy-mm-dd}`, `proposals/{yyyy-mm-dd}` (UTC days) | integer counter | `netlify/lib/cost.ts` |
| `proposals` | `p_{uuid}` | `Proposal` (`netlify/lib/proposals.ts`): agent, title, summary, files with before/after, `baseCommitSha`, status, `createdAt`, `createdBy` = Supabase `sub` | `agent-tools.ts`, approve/reject functions |
| `audit` | `{ISO timestamp}-{8 hex}` | `{ event, id, agent?, by: <Supabase sub>, sha? }` | `audit()` in `proposals.ts` |

- Users are identified by the Supabase `sub` (UUID) only.
  - **No email, IP, JWT or secret is stored in Blobs.**
  - The approver's email can be looked up from the `sub` in the Supabase dashboard when needed (data minimisation).
  - Commit messages hold neither the email nor the id, because commits are public.
- Not created: `sessions` (Supabase owns sign-in; chat history is client-side) and `jobs` (ADR 0003). Add them to `StoreName` only together with an ADR update.
- Test mode (local only, refused on Netlify) swaps in an in-memory store with the same `KV` interface and the same ETag semantics.

## Alternatives considered
1. **Default (eventual) consistency.** Two Approve clicks within 60 s could both read `pending` and commit twice. Rejected.
2. **One store with prefixed keys.** Works, but per-store names make listing and cleanup simpler, and a mistake in one prefix can't touch other data.
3. **An external database (Supabase Postgres).** It is already a vendor we use, but it would make the console depend on a database and a service-role key. That goes against D1 and the "no service-role key" consequence of D7.

## Consequences
- \+ Approve is single-use: `pending → approving` is a compare-and-set before any GitHub write.
- − Nothing is deleted yet. Proposals expire logically after 24 h (checked at approve time); audit grows without limit. Volume is tiny (≤ 20 proposals a day), so cleanup is a later task.
- − If the approve function dies between `approving` and the final write (60 s stop), the proposal stays `approving` and can't be retried. Follow-up: treat `approving` older than 2 minutes as retryable after re-checking the branch head.
- − Strong reads are slower than eventual ones. That is irrelevant at console volumes.
