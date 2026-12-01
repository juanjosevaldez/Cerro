# Claude streaming (SSE)

Source: https://platform.claude.com/docs/en/build-with-claude/streaming (read 2026-12-01)

## SDK
```ts
const client = new Anthropic();
await client.messages
  .stream({ messages: [{ role: "user", content: "Hello" }], model: "claude-opus-5-5", max_tokens: 1024 })
  .on("text", (text) => { console.log(text); });
```
`await stream.finalMessage()` returns the accumulated `Message`.

## Event flow (quoted structure)
1. `message_start` — a `Message` with empty `content`.
2. Per content block: `content_block_start`, any number of `content_block_delta`, `content_block_stop`. "Each content block has an `index` that corresponds to its index in the final Message `content` array."
3. One or more `message_delta` — top-level changes such as `stop_reason`. "The token counts shown in the `usage` field of the `message_delta` event are *cumulative*."
4. `message_stop`.

Also:
- "Event streams might also include any number of `ping` events."
- Error events can arrive after HTTP 200, e.g. `event: error` / `data: {"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}`. "If you use the SDK, your code doesn't receive this event. The SDK ends the stream, and the code that reads the stream gets an error instead."
- "new event types may be added, and your code should handle unknown event types gracefully."

## Delta types
- `text_delta`: `{"type": "text_delta", "text": "ello frien"}`
- `input_json_delta` for `tool_use` blocks: partial JSON strings; "the final `tool_use.input` is always an *object*". Accumulate and parse at `content_block_stop`, or use the SDK helpers.
- `thinking_delta` for thinking blocks.

## Raw format
```
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}
```

## Recovering an interrupted stream (Claude 4.6 and later)
Capture the partial text, then send a **user** message such as "Your previous response was interrupted and ended with [previous_response]. Continue from where you left off." (Prefill is not allowed on these models.) "Tool use and thinking blocks cannot be partially recovered."

## Beach Day use
The chat function re-emits only text deltas and tool status to the browser as its own SSE, aborts upstream at ~50 s (Netlify 60 s limit) and uses the recovery prompt above to continue.
