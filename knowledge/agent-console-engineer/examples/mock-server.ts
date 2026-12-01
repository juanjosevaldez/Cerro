// Tiny local HTTP server used by the examples to stand in for api.anthropic.com and api.github.com.
// It records every request and answers from a script, so examples run offline and cost nothing.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export type Recorded = { method: string; url: string; headers: IncomingMessage["headers"]; body: any };
export type Handler = (req: Recorded, res: ServerResponse) => void;

export async function startMock(handler: Handler) {
  const requests: Recorded[] = [];
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const rec: Recorded = { method: req.method!, url: req.url!, headers: req.headers, body: raw ? JSON.parse(raw) : undefined };
    requests.push(rec);
    handler(rec, res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, requests, close: () => new Promise<void>((r) => server.close(() => r())) };
}

/** Write a list of SSE events exactly in the format the Claude streaming docs show. */
export function sse(res: ServerResponse, events: Array<Record<string, unknown>>) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  res.end();
}

export function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}
