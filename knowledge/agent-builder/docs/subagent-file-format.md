# Claude Code subagent file format

Source: https://code.claude.com/docs/en/sub-agents (read 2026-12-01)

## Location and loading
| Location | Scope | Priority |
|---|---|---|
| Managed settings | organization | 1 |
| `--agents` CLI flag | session | 2 |
| `.claude/agents/` | **project (ours)** | 3 |
| `~/.claude/agents/` | user | 4 |
| plugin `agents/` | plugin | 5 |
"Claude Code watches `~/.claude/agents/` and `.claude/agents/` … the next delegation uses the updated definition, with no restart needed."

## Frontmatter
"Only `name` and `description` are required." "Multi-word field names use camelCase … and must match the table exactly: **Claude Code ignores a field it doesn't recognize without reporting an error.**"
| Field | Notes |
|---|---|
| `name` | unique, ≤ 256 chars, no `:`; "The filename doesn't have to match" (we match anyway) |
| `description` | "When Claude should delegate to this subagent"; keep brief (combined descriptions over 15,000 tokens trigger a warning) |
| `tools` | comma list or YAML list; inherits all if omitted; `Agent(a, b)` allow-list only for `--agent` main thread |
| `disallowedTools` | removes tools |
| `model` | `sonnet`, `opus`, `haiku`, `fable`, full ID, or `inherit` |
| `permissionMode` | `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan` |
| `maxTurns` | output marked partial when reached |
| `skills` | "Skills to preload… The full skill content is injected, not only the description." |
| `mcpServers`, `hooks`, `memory` (`user`/`project`/`local`), `background`, `omitClaudeMd`, `effort`, `isolation: worktree`, `color`, `initialPrompt`, `experimental.cacheTtl` | optional |
`color`: `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan`.

## Body
"The body becomes the system prompt." Subagents get it "plus basic environment details like the working directory, not the Claude Code system prompt."

## Files Claude Code skips
- no `name` (treated as documentation); `---` not on line 1; `name` starting with `-`, containing `:` or > 256 chars; `name` without `description`; YAML that doesn't parse.
- Check: `claude plugin validate .claude/agents` (doesn't flag a parseable file without `name`). `claude --debug` logs unrecognised fields ("does not recognize or apply").

## Beach Day conventions
Body starts with `## Personality` (the Agent Console shows it); experts never list `Agent`; every expert has a `## Before you answer` section pointing to `knowledge/<name>/`.
