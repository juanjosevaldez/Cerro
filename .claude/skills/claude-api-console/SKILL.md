---
name: claude-api-console
description: "Claude API usage for the Beach Day Agent Console from Netlify Functions in TypeScript: models, streaming, tool use, thinking and effort, refusals, caching and errors. Use when writing or reviewing any code that calls the Claude API."
user-invocable: false
---

# Claude API (Agent Console)

Source: `docs/04-agent-console.md` §4.2 and https://platform.claude.com/docs. Check the official docs or the SDK before using any field not listed here.

- SDK: `@anthropic-ai/sdk`, server side only. Let the SDK set the auth headers: version 1.16.0 sends the key as `Authorization: Bearer` (verified), not `x-api-key`. The key comes from `ANTHROPIC_API_KEY` in Netlify environment variables and never reaches the browser.
- Models: default `claude-opus-5-5`; cheaper options `claude-sonnet-5-5` and `claude-haiku-5-5`. Agent aliases map to these (`opus`, `sonnet`, `haiku`; `inherit` → opus). Never append date suffixes.
- Thinking: `thinking: { type: "adaptive" }`. On Opus 5.5 it cannot be disabled; control cost with `output_config: { effort }` (Opus 5.5 default is `medium`, so set it explicitly: `low` for chat, `high` for code proposals).
- Tools: define with `strict: true` and `additionalProperties: false`. Use `tool_choice: { type: "auto" }`; forced `any`/`tool` returns 400 on Opus 5.5 and Sonnet 5.5. Return all `tool_result` blocks for one turn in a single user message; use `is_error: true` for failures. Parse tool input with `JSON.parse`, never string matching.
- No assistant prefill (400 on current models). Use the system prompt or structured outputs.
- Always check `stop_reason` before reading content: `end_turn`, `tool_use`, `max_tokens`, `pause_turn`, `refusal`, `model_context_window_exceeded`. Enable server-side fallbacks for Opus 5.5 and Sonnet 5.5, not Haiku 5.5, which has none (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`) and still show a clear message on refusal. Discard partial output after a mid-stream refusal; sum `usage.iterations` for spend (`knowledge/agent-console-engineer/docs/claude-refusals-and-fallback.md`).
- Streaming: `client.messages.stream(...)`, forward only text deltas and tool status to the browser as SSE, then `await stream.finalMessage()`. Use streaming for any long output (`max_tokens` around 16k for chat, 32–64k for jobs).
- Caching: put the agent system prompt (plus its preloaded skills) before a `cache_control: { type: "ephemeral" }` breakpoint. Keep timestamps out of the cached prefix.
- Errors: catch SDK error classes most-specific-first (rate limit → honour `retry-after`; 5xx → one retry; 4xx → user-facing error). Never forward raw API errors to the browser.
- Record `usage` (input, output, cache read tokens) per request for the budget counters.
- Every console function verifies the Supabase JWT and `app_metadata.role === "super_admin"` (D7, see `web-app-security`) before it calls Claude or GitHub.
- CI never calls the real API; tests use a mocked client.
