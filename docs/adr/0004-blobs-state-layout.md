# ADR 0004: Server state in Netlify Blobs: three stores, strong consistency, compare-and-set

- **Status:** Accepted (technical) by `software-architect`, 2026-12-01. It records what `netlify/lib/store.ts` does. Changing a key format later needs a migration or a fresh store name.
- **Date:** 2026-12-01
- **Serves:** D1 (no database; state in Blobs), D4 (quotas enforced in code), D7 (no sessions store: Supabase holds sign-in)
- **Review history:** 2026-12-01 wave 2: added the per-user token key and `Proposal.approvingAt`; stuck-approve follow-up done (`agent-console-engineer`), checked against the code by `software-architect`.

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
| `ratelimit` | `chats/{userId}/{yyyy-mm-dd}` (chats per user), `tokens/{userId}/{yyyy-mm-dd}` (tokens per user, cap 5,000,000), `spend-microusd/{yyyy-mm-dd}` (site-wide USD × 10⁶), `proposals/{yyyy-mm-dd}` (site-wide) — UTC days | integer counter | `netlify/lib/cost.ts` |
| `proposals` | `p_{uuid}` | `Proposal` (`netlify/lib/proposals.ts`): agent, title, summary, files with before/after, `baseCommitSha`, status (`pending`, `approving`, `committed`, `rejected`, `stale`, `expired`), `createdAt`, `createdBy` = Supabase `sub`, optional `approvingAt` (ms, start of the current approve attempt), `commitSha`, `commitUrl`, `staleFiles` | `agent-tools.ts`, approve/reject functions |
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
- ~~− If the approve function dies between `approving` and the final write, the proposal stays `approving` and can't be retried.~~ **Done (wave 2):** an Approve on a proposal that has been `approving` for more than 2 minutes (`APPROVING_STUCK_MS`, from `approvingAt`) claims recovery with compare-and-set, looks for a `Proposal: <id>` commit in the last 50 first-parent commits of main back to `baseCommitSha`, and marks it `committed` if found; otherwise it resets to `pending` and approves normally (stale check included). See `docs/04` §4.4.
- − Recovery limits. (1) It walks at most 50 commits; if more than 50 commits landed on main since the proposal's base, a landed commit is not found, the proposal returns to `pending`, and the content-based stale check then reports `stale`. Safe, but the status is wrong. (2) Each step is one GitHub call with an 8 s timeout and no overall budget: 50 slow calls could exceed the 60 s stop. The function dies, the proposal stays `approving`, and the next recovery repeats the walk. (3) If `commitFiles()` *throws* while updating the ref (for example a timeout after GitHub applied it), the proposal goes back to `pending` although main may have moved. The retry's stale check prevents a double commit in practice, because the files at head no longer match `before`.
- − Strong reads are slower than eventual ones. That is irrelevant at console volumes.
