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
7. `PATCH /repos/{o}/{r}/git/refs/heads/main` with `{ sha, force: false }`. Outcomes: 200 = committed; 409 or 422 (not a fast-forward) = re-run from step 2 once, then mark `stale`. **Any other outcome (a throw, a timeout or any other status) is unknown**: the commit may exist, so the proposal stays `approving`, the API returns `502 commit_unknown`, and it never goes back to `pending`.
8. Mark the proposal `committed` with SHA and URL using compare-and-set; write an audit entry.

## Recovery of an `approving` proposal
- After 2 minutes, look for the commit: match only the fixed closing block of the message (`proposalFooter()`) **and** check that the proposal's file contents are present in that commit.
- Walk at most 50 commits, with a 30 s deadline. If that is inconclusive, mark the proposal `stale`; never guess.

## Details
- Commit message: `agent(<name>): <title>`, a blank line, the summary, `Proposal: <id>`, and `Approved via Agent Console`. `commitMessage()` strips reserved lines (`Proposal:` and `Approved via Agent Console`) and trailer lines from model-written text, so only the fixed `proposalFooter()` block carries them.
- Headers: `Authorization: Bearer $GITHUB_TOKEN`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version`.
- The contents endpoint (`PUT /contents/{path}`) is one commit per file and must not run in parallel with deletes. Use it only for single-file changes, if at all.
- Never force-push. Never write to other branches or repos. Never touch `.github/workflows` (the token has no Workflows permission).
- Tests mock GitHub with recorded responses. CI never writes to GitHub.
