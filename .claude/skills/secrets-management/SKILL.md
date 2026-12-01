---
name: secrets-management
description: "Handling Beach Day credentials: the fine-grained GitHub token, Anthropic key and job-runner secret, plus which Supabase values are public, including where they live, permissions, rotation and leak response. Use when creating, rotating or using any secret."
user-invocable: false
---

# Secrets and credential management

| Secret | Where | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Netlify env (secret) | Set a spend limit in the Anthropic Console too |
| `GITHUB_TOKEN` | Netlify env (secret) | Fine-grained PAT (D5): repo `juanjosevaldez/Cerro` only; Contents read/write and Metadata read; no Workflows or Administration; expiry ≤ 90 days |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Netlify env (public) | D7: safe in the browser. Never add the Supabase service-role key or JWT secret |
| `JOB_RUNNER_SECRET` | Netlify env (secret) | Not needed until background jobs exist. Authenticates the internal call to the background function |

## Rules
- Retired by D7: `CONSOLE_PASSWORD_HASH` and `SESSION_SECRET`. Remove them from Netlify if present.
- Only functions read secrets. Never send them to the browser, logs, Blobs, prompts, commits or docs.
- Free plan (D4): env scopes aren't selectable, so builds can see secrets. Build scripts must not print the environment.
- Rotation: calendar a reminder 7 days before the token expires. Create the new token → update the Netlify env → redeploy → verify Approve works → delete the old token.

## Leak response
1. Revoke immediately (GitHub token page or Anthropic Console).
2. Rotate and redeploy.
3. Review the `audit` store and the repo history.
4. Record an incident note in `docs/`.

Local development uses `netlify env:import` or a git-ignored `.env`; it is never committed.
