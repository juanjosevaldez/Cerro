# Claude refusals and fallback

Source: https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback (fetched as Markdown with curl, read 2026-12-01). Quotes are verbatim; check the page before relying on anything not quoted here.

## A refusal is a normal response
"When that happens, you receive a normal response, not an error, with `stop_reason: "refusal"`. Its `stop_details.category` names the policy area." Check `stop_reason` before reading content. `stop_details.recommended_model` is "present only on requests that set `fallbacks`... a hint, not a guarantee."

## Which models support server-side fallback
- The page lists these as refusing models: Claude Fable 5.x, Claude Opus 5.5, Claude Opus 5, Claude Sonnet 5.5 and Claude Haiku 5.5.
- Server-side fallback: "set `fallbacks` to `"default"`, and the API retries a declined request on the fallback model Anthropic recommends for its refusal category. For categories with no recommended fallback, the refusal stands."
- **Haiku 5.5 does not support it:** "Claude Haiku 5.5 has no server-side fallback: with `fallbacks: "default"`, a declined request stays declined, and a list of fallback models returns a 400 error." For Haiku use the SDK middleware or write the retry yourself ("Claude Haiku 5.5 has neither server-side fallback nor fallback credit").
- Request shape: `fallbacks: "default"` plus the beta header `server-side-fallback-2026-07-01`. It is beta, and "not supported on the Message Batches API".
- Only a safety classifier decline triggers fallback: "A rate limit, overload, or server error on the requested model is returned to you as-is."

## Discard partial output after a mid-stream refusal
"A refusal can arrive before any output, or mid-stream after partial output. In either case, treat any partial output as incomplete and discard it."
With server-side fallback on a streaming request, the `fallback` content block marks the boundary and "the fallback model continues from the partial output. Only the partial output's `text` blocks are passed to the fallback model as context." On a non-streaming request "the response omits the declined model's partial output". In the console, the server tells the browser to remove the withdrawn text (SSE `discard`) before the fallback answer streams.

## Echoing a fallback turn (which blocks to keep or drop)
"On the next turn, send the assistant content back as you received it", with these rules:

| Block type | On the next turn |
|---|---|
| `fallback` | Keep it exactly where it appeared (its position validates the thinking blocks around it; omitting or moving it gets the request rejected). |
| `text` | Keep. |
| Any block after the final `fallback` block | Keep. |
| `thinking`, `redacted_thinking`, or `connector_text` before the final `fallback` block | Drop. |
| Client-side `tool_use` before the final `fallback` block | Drop. |
| `server_tool_use` before the final `fallback` block | Keep when paired with its result. Drop when it has no matching result. |

Also: "For multi-turn conversations, keep using the fallback model for subsequent turns rather than switching back."

## Billing and `usage.iterations`
- "The `usage.iterations` array records every attempt. A model that declined appears as an ordinary `message` entry, and the model that served the turn appears as a `fallback_message` entry."
- "The `usage.iterations` array is the per-attempt record of what you're billed. The top-level `usage` counts describe only the attempt that produced the returned message. Tokens from different models are never summed into one field." So the spend counters must add up `usage.iterations`, not only top-level `usage`.
- "Every attempt that produced output, including one that declined partway through its response, is billed separately." An attempt that declined before any output is billed only for the billed refusal categories.
- Detect a fallback with a `fallback_message` entry in `usage.iterations`; the serving model is the response's top-level `model`.
- Fallback credit offsets the fallback request's prompt-cache miss, but "A Claude Haiku 5.5 refusal carries no fallback credit".

## Console implications
- Opus 5.5 and Sonnet 5.5: `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`, and still show a clear message if the refusal stands.
- Haiku 5.5: no server-side fallback. Show the refusal message or write a manual retry.
