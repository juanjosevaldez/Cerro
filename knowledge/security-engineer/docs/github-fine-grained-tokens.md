# GitHub fine-grained personal access tokens

Source: GitHub Docs, "Managing your personal access tokens", https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens (read 2026-12-01); permission names from the REST endpoint pages (contents, git trees/commits/refs).

Quoted:
- "Each token is limited to access resources owned by a single user or organization."
- "Each token can be further limited to only access specific repositories for that user or organization."
- "Each token is granted specific, fine-grained permissions…" "You should choose the minimal permissions necessary for your needs."
- "Tokens always include read-only access to all public repositories on GitHub."
- Expiry: "If not provided, the default is 30 days, or less if the target has a token lifetime policy set."
- "Personal access tokens are like passwords, and they share the same inherent security risks."
- "You should delete a personal access token if it is no longer needed."
- Organizations can require approval; such tokens stay `pending` until approved.

## Beach Day token (decision D5)
- Resource owner: the repo owner. Repository access: **Only select repositories → Cerro**.
- Permissions: **Contents: Read and write** (needed by contents, trees, commits and refs endpoints) and **Metadata: Read** (always included). Nothing else.
- Not granted: **Workflows** (updating files under `.github/workflows` requires "Contents (write) and Workflows (write)"), Administration, Actions, Secrets.
- Expiry ≤ 90 days; rotate (see `secrets-management` skill). Stored only as `GITHUB_TOKEN` in Netlify.
