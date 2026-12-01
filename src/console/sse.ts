// Read our /api/agents/chat SSE stream with fetch + streams (pattern from knowledge/frontend-engineer).
export type ChatHandlers = { onEvent(event: string, data: any): void };

export async function postSse(url: string, token: string, body: unknown, h: ChatHandlers, signal?: AbortSignal): Promise<void> {
  const res = await fetch(url, {
    method: "POST", signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const detail = await res.json().catch(() => ({}));
    throw Object.assign(new Error(`chat failed: ${res.status}`), { status: res.status, detail });
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let cut;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {
        const raw = buffer.slice(0, cut); buffer = buffer.slice(cut + 2);
        const event = /^event: (.*)$/m.exec(raw)?.[1] ?? "message";
        const dataLine = /^data: (.*)$/m.exec(raw)?.[1];
        if (dataLine === undefined) continue;
        let data: unknown; try { data = JSON.parse(dataLine); } catch { continue; }
        h.onEvent(event, data);
      }
    }
  } finally { reader.releaseLock(); }
}
