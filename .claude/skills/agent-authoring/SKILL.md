---
name: agent-authoring
description: "How to write and edit the project's Claude Code subagents in .claude/agents and skills in .claude/skills. Use when creating, changing or reviewing an agent or skill file, choosing its model, tools or skills, or writing its Personality section."
user-invocable: false
---

# Agent and skill authoring

Source: https://code.claude.com/docs/en/sub-agents and https://code.claude.com/docs/en/skills

## Subagent files (`.claude/agents/<id>.md`)
- YAML frontmatter must start on line 1. Required: `name` (lowercase-hyphen id, no `:`), `description` (when to delegate).
- Fields used in this project: `name`, `description`, `tools`, `model`, `color`, `skills`. Others exist (`disallowedTools`, `effort`, `maxTurns`, `memory`, `isolation`, `permissionMode`, `hooks`, `mcpServers`…). **Unknown fields are silently ignored**, so never invent fields such as `personality`.
- `model`: `opus`, `sonnet`, `haiku`, `fable`, a full ID, or `inherit`.
- `tools`: comma list. Omit `Agent` for every expert, so experts cannot spawn subagents and must hand work back through the orchestrator. Only `orchestrator` lists `Agent(...)`.
- `skills`: list of project skill names; their full text is injected at startup (max 32). A skill with `disable-model-invocation: true` cannot be preloaded.
- `color`: red, blue, green, yellow, purple, orange, pink or cyan.
- Body = system prompt. It must start with `## Personality` (2–4 sentences); the Agent Console shows that section. Then: mission, responsibilities, what it owns and reviews, rules, and the report format (ending with `## Handoffs`).

## Skill files (`.claude/skills/<name>/SKILL.md`)
- Folder name = skill name (lowercase-hyphen). Frontmatter: `name`, `description` (key use case first; the listing truncates at 1,536 characters), `user-invocable: false` for background knowledge.
- Keep the body short and imperative: it is injected into every agent that lists it. Put detail in `docs/` or supporting files and link to them. Keep it under 500 lines.

## Checklist after any change
- `name` is unique; every skill listed in `skills:` exists in `.claude/skills/`.
- `docs/expert-roster.md` skill tables still match the agents' `skills:` lists.
- YAML parses (run `claude plugin validate .claude/agents` and `.claude/skills` where available).
