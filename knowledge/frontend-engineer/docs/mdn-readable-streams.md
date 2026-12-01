# MDN: reading a fetch response as a stream

Source: https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams (read 2026-12-01)

```js
const reader = response.body.getReader();
reader.read().then(({ done, value }) => { /* … */ });
```
- A chunk: `{ value: theChunk, done: false }`; closed stream: `{ value: undefined, done: true }`; an errored stream rejects the promise.
- Getting a reader "locks it to the stream — no other reader may read this stream until this reader is released" (`releaseLock()`).
- To discard everything, call `ReadableStream.cancel()` or `reader.cancel()`.
- Streams can be piped through transforms with `pipeThrough()` (e.g. `new TextDecoderStream()` to turn bytes into text).

## Beach Day use (chat)
`fetch('/api/agents/chat', { method: 'POST', … })` → `res.body.pipeThrough(new TextDecoderStream()).getReader()` → buffer text, split on blank lines (`\n\n`) into SSE events; an event can be split across chunks, so keep the remainder. Cancel the reader when the user leaves the chat.
