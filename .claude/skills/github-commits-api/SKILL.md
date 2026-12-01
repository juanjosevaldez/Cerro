---
name: github-commits-api
description: "Committing approved Agent Console proposals to GitHub: fine-grained token, Git Data API multi-file commit, conflict detection, fast-forward-only ref update and commit messages. Use when building or reviewing the approve-and-commit flow."
user-invocable: false
---

# GitHub commits API

Reference: `docs/04-agent-console.md` §4.4. Repo `juanjosevaldez/Cerro`, branch `main` (D3), fine-grained token (D5).

## Approve flow (one atomic commit)
1. Re-validate the stored proposal (allow-list, sizes, path normalisation) with the `llm-agent-security` rules.
2. `GET /repos/{o}/{r}/git/ref/heads/main` → head SHA.
3. If head ≠ `baseCommitSha`: compare the two commits. If any proposed path changed since the base, mark the proposal `stale` and stop. Otherwise continue on the new head.
4. `GET /repos/{o}/{r}/git/commits/{head}` → tree SHA.
5. `POST /repos/{o}/{r}/git/trees` with `base_tree` and entries `{ path, mode: "100644", type: "blob", content }`. To delete a file, send `sha: null`.
6. `POST /repos/{o}/{r}/git/commits` with `message`, `tree`, `parents: [head]`.
7. `PATCH /repos/{o}/{r}/git/refs/heads/main` with `{ sha, force: false }`. On 422 (not a fast-forward), re-run from step 2 once, then mark `stale`.
8. Mark the proposal `committed` with SHA and URL using compare-and-set; write an audit entry.

## Details
- Commit message: `agent(<name>): <title>`, a blank line, the summary, `Proposal: <id>`, and `Approved via Agent Console`.
- Headers: `Authorization: Bearer $GITHUB_TOKEN`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version`.
- The contents endpoint (`PUT /contents/{path}`) is one commit per file and must not run in parallel with deletes. Use it only for single-file changes, if at all.
- Never force-push. Never write to other branches or repos. Never touch `.github/workflows` (the token has no Workflows permission).
- Tests mock GitHub with recorded responses. CI never writes to GitHub.
