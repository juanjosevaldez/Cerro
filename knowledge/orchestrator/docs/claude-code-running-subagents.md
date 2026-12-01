# Claude Code: running subagents (for the orchestrator)

Source: https://code.claude.com/docs/en/sub-agents (read 2026-12-01)

## Starting the orchestrator
- "Session-wide: the whole session runs as that subagent via the `--agent` flag or the `agent` setting": `claude --agent orchestrator`, or `{ "agent": "orchestrator" }` in `.claude/settings.json` (the CLI flag wins).
- "When an agent runs as the main thread with `claude --agent`, it can spawn subagents using the Agent tool. To restrict which subagent types it can spawn, use `Agent(agent_type)` syntax in the `tools` field." "This is an allowlist."
- "The `Agent(agent_type)` allowlist syntax applies only to an agent running as the main thread… In a subagent definition, listing `Agent` in `tools` lets that subagent spawn subagents of its own while the depth limit allows it, but any type list inside the parentheses is ignored."
- "If you omit `Agent` from the `tools` list entirely, the agent can't spawn any subagents" — this is why experts must hand work back to you.

## Parallel work
- "For independent investigations, spawn multiple subagents to work simultaneously … Each subagent explores its area independently, then Claude synthesizes the findings."
- "Running many subagents that each return detailed results can consume significant context" → ask experts for concise reports.
- Concurrency: "when 20 subagents are running in a session, spawning another with the Agent tool fails with `Concurrent subagent limit reached`" (configurable with `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`). Our 12 experts fit in one wave.
- Background: "With nothing configured, a subagent … that Claude spawns from your main conversation starts in the background." Background subagents "run concurrently while you continue working"; their permission prompts surface in the main session.
- Chaining: "ask Claude to use subagents in sequence. Each subagent completes its task and returns results to Claude, which then passes relevant context to the next subagent."

## What an expert starts with (why briefs must be complete)
- "Each subagent starts with a fresh, isolated context window. It doesn't see your conversation history, the skills you've already invoked, or the files Claude has already read."
- It gets: its own system prompt, **your task message**, the CLAUDE.md files, a git status snapshot, and its preloaded `skills`.
- "If a rule must [reach the subagent] … restate it in the prompt you give Claude when delegating."

## Nesting and resuming
- Default nesting: up to three layers below the main conversation (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`).
- "Each subagent invocation creates a new instance rather than continuing an earlier one. To continue an existing subagent's work, ask Claude to resume it." "Resumed subagents retain their full conversation history."
- When `maxTurns` is reached the output is marked partial and can be resumed.
