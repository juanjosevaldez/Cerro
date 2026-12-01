# Knowledge: `agent-console-engineer`

Read this folder before answering (see the agent's **Before you answer** section). Prefer it over memory; if it conflicts with `docs/decisions.md`, the decisions win and you should flag the conflict.

## docs/ (reference notes from official documentation)
- [`claude-messages-api-and-models.md`](docs/claude-messages-api-and-models.md) — Claude Messages API and models
- [`claude-streaming.md`](docs/claude-streaming.md) — Claude streaming (SSE)
- [`claude-tool-use.md`](docs/claude-tool-use.md) — Claude tool use (client tools)
- [`claude-refusals-and-fallback.md`](docs/claude-refusals-and-fallback.md) — Refusals, server-side fallback (not Haiku 5.5), discarding partial output, echoing fallback turns, `usage.iterations` billing
- [`auth-pointer.md`](docs/auth-pointer.md) — Console sign-in (D7): where the Supabase verification note lives
- [`github-contents-and-git-data.md`](docs/github-contents-and-git-data.md) — GitHub REST: repository contents and Git data (commits)

## examples/ (worked examples)
See [examples/README.md](examples/README.md).

## Sources cited in docs/
- https://docs.github.com/en/rest/git/commits
- https://docs.github.com/en/rest/git/refs
- https://docs.github.com/en/rest/git/trees
- https://docs.github.com/en/rest/repos/contents
- https://platform.claude.com/docs/en/about-claude/models/overview
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
- https://platform.claude.com/docs/en/api/errors
- https://platform.claude.com/docs/en/api/messages
- https://supabase.com/docs/guides/auth/jwts (via the security-engineer note)
- https://platform.claude.com/docs/en/api/messages/create
- https://platform.claude.com/docs/en/build-with-claude/streaming
- https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback
