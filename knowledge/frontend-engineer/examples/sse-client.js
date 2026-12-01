// Browser module: read our /api/agents/chat SSE stream with fetch + streams (MDN pattern).
// Handles events split across network chunks. Renders text with textContent only (never innerHTML).
export async function readChat(url, body, { onText, onDone, signal }) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-requested-with": "beach-day" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw new Error(`chat failed: ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let cut;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {          // one complete SSE event
        const raw = buffer.slice(0, cut); buffer = buffer.slice(cut + 2);
        const event = /^event: (.*)$/m.exec(raw)?.[1] ?? "message";
        const data = JSON.parse(/^data: (.*)$/m.exec(raw)?.[1] ?? "null");
        if (event === "text") onText(data.delta);
        else if (event === "done") onDone(data);
        // unknown events are ignored on purpose
      }
    }
  } finally {
    reader.releaseLock();
  }
}
