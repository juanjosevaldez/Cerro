# GitHub REST: repository contents and Git data (commits)

Sources (read 2026-12-01):
- Repository contents: https://docs.github.com/en/rest/repos/contents
- Git trees: https://docs.github.com/en/rest/git/trees
- Git commits: https://docs.github.com/en/rest/git/commits
- Git references: https://docs.github.com/en/rest/git/refs

## Get and update file contents (Contents API)
- `GET /repos/{owner}/{repo}/contents/{path}?ref=main` → JSON with base64 `content`, `encoding`, `sha`.
  - ≤ 1 MB: all features. 1–100 MB: only `raw` or `object` media types. > 100 MB: not supported.
- `PUT /repos/{owner}/{repo}/contents/{path}` "Create or update file contents": body `message`, base64 `content`, `sha` (**required when updating**), optional `branch`, `committer`. One commit per file.
- `DELETE /repos/{owner}/{repo}/contents/{path}`: `message`, `sha`, `branch`.
- Warning (quoted): "If you use this endpoint and the "Delete a file" endpoint in parallel, the concurrent requests will conflict and you will receive errors. You must use these endpoints serially instead."
- Fine-grained token permission: **Contents: write** (plus Workflows: write for files in `.github/workflows`, which our token deliberately lacks).

## One atomic multi-file commit (Git data API)
1. `GET /repos/{o}/{r}/git/ref/heads/main` — "The `:ref` in the URL must be formatted as `heads/<branch name>`". Contents: read.
2. `GET /repos/{o}/{r}/git/commits/{commit_sha}` → `tree.sha`. Contents: read.
3. `POST /repos/{o}/{r}/git/trees` with `base_tree` and `tree: [{ path, mode: "100644", type: "blob", content }]`; `sha: null` deletes a path. "Entries defined in `tree` overwrite items from `base_tree` with the same `path`." Contents: write.
4. `POST /repos/{o}/{r}/git/commits` with required `message`, `tree`, and `parents: [headSha]` → `201` with `sha`, `html_url`. Contents: write. Author defaults to the authenticated user.
5. `PATCH /repos/{o}/{r}/git/refs/heads/main` with `{ sha, force: false }`. "Leaving this out or setting it to `false` will make sure you're not overwriting work." Errors: `409`, `422` ("Validation failed…"). Contents: write.

The trees docs: "If you use this endpoint to add, delete, or modify file contents in a tree, you will need to commit the tree and then update a branch to point to the commit using the "Create a commit" and "Update a reference" endpoints."

## Headers
`Authorization: Bearer <fine-grained token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2026-03-10` (the version the docs pages showed).
