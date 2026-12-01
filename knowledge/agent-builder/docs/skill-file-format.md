# Claude Code skill file format

Source: https://code.claude.com/docs/en/skills (read 2026-12-01)

- Project skills: `.claude/skills/<skill-name>/SKILL.md`. "The directory name, or the frontmatter `name` when you set one, becomes the command you type."
- "All fields are optional. Only `description` is recommended." Unknown fields are ignored silently. Frontmatter is read only if `---` is the first line; malformed YAML loads the body with empty metadata.
- Key fields:
  - `name`, `description` ("Put the key use case first: the combined `description` and `when_to_use` text is truncated at 1,536 characters"), `when_to_use`;
  - `disable-model-invocation: true` (manual only; **"Also prevents the skill from being preloaded into subagents"**);
  - `user-invocable: false` ("Only Claude can invoke the skill… Use for background knowledge");
  - `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context: fork` + `agent`, `paths`, `hooks`, `arguments`, `argument-hint`, `metadata`, `license`, `compatibility`.
- "Keep the body itself concise. Once a skill loads, its content stays in context across turns, so every line is a recurring token cost." "Keep `SKILL.md` under 500 lines."
- Supporting files: link `reference.md`/`examples.md` from SKILL.md so they load only when needed.
- Reserved names: `synced`, `anthropic-skills`. Avoid names of bundled skills (we renamed ours to `claude-api-console`, `code-review-standards`).
- Validate: `claude plugin validate .claude/skills`.
