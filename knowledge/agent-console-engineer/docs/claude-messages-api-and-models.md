# Claude Messages API and models

Sources (read 2026-12-01):
- Messages reference: https://platform.claude.com/docs/en/api/messages
- Create a Message: https://platform.claude.com/docs/en/api/messages/create
- Models overview: https://platform.claude.com/docs/en/about-claude/models/overview
- Errors: https://platform.claude.com/docs/en/api/errors

## Request
- `POST https://api.anthropic.com/v1/messages`, headers `x-api-key`, `anthropic-version`, `content-type: application/json` (as documented for raw HTTP). The TypeScript SDK sets them for you. **Observed** with `@anthropic-ai/sdk` 1.16.0 (2026-12-01): it sends the key as `authorization: Bearer <key>` and `anthropic-version: 2026-10-21`. Let the SDK set the auth headers; do not hand-build them, and do not assert on `x-api-key` in tests.
- Required body: `model`, `max_tokens`, `messages`. Optional: `system`, `tools`, `tool_choice`, `stream`, `thinking`, `output_config` (effort, format).
- `stop_reason` values: `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`. Check it before reading `content`.

## Current models (models overview table)
| Model | API ID | Price in/out per MTok | Thinking | Default effort | Context / max output |
|---|---|---|---|---|---|
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | Adaptive (always on) | `medium` | 1M / 128K |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 | Adaptive | `high` | 1M / 128K |
| Claude Haiku 5.5 | `claude-haiku-5-5` | from $0.10 / $0.50 | Adaptive | `medium` | 1M / 128K |
| Claude Fable 5.2 | `claude-fable-5-2` | $8 / $40 | Adaptive (always on) | `high` | 1M / 128K |

The docs recommend: "If you're unsure which model to use, start with Claude Opus 5.5 for most workloads."
Agent `model:` aliases in `.claude/agents` map to these IDs (opus → `claude-opus-5-5`, sonnet → `claude-sonnet-5-5`, haiku → `claude-haiku-5-5`, fable → `claude-fable-5-2`).

## Validation errors to design around (errors page, "Common validation errors")
- **Prefill not supported** — no trailing assistant message.
- **Thinking cannot be disabled** on Opus 5.5 — control cost with `output_config.effort`.
- **Forced tool use not supported** — `tool_choice` `any`/`tool` returns 400 on Opus 5.5 / Sonnet 5.5; use `auto`.
- **Thinking blocks cannot be modified** — pass thinking blocks back unchanged in multi-turn tool loops.

## HTTP errors (errors page)
`400 invalid_request_error` (also returned when an org spend limit is reached), `401 authentication_error`, `402 billing_error`, `403 permission_error`, `404 not_found_error`, `409 conflict_error`, `413 request_too_large` (Messages API max request 128 MB), `429 rate_limit_error`, `500 api_error`, `504 timeout_error`, `529 overloaded_error`.
- A 401 whose message begins "CORS requests are not allowed for this Organization" means the request came from a browser. Beach Day never calls the API from the browser anyway.
- Retries: "By default, the SDK retries a failed request up to two times (three attempts in all)." It follows `x-should-retry`, otherwise retries connection errors, timeouts, 408, 409, 429 and ≥ 500, waiting per `retry-after` or "exponential backoff from 0.5 to 8 seconds".
- "The SDK doesn't retry an error in a stream."
- For long requests "use the streaming Messages API".
