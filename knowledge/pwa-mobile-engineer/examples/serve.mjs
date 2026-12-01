// Minimal static file server for the PWA examples (localhost counts as a secure context).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".css": "text/css" };

export async function serve(root) {
  const hits = [];
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    hits.push(path);
    if (path.startsWith("/api/")) {                    // stands in for a Netlify Function
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify({ now: Date.now() }));
    }
    const file = normalize(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    try {
      const body = await readFile(file);
      const headers = { "content-type": TYPES[extname(file)] ?? "application/octet-stream" };
      if (path === "/sw.js") headers["cache-control"] = "no-cache";
      res.writeHead(200, headers); res.end(body);
    } catch { res.writeHead(404); res.end("not found"); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://localhost:${server.address().port}`, hits, close: () => new Promise((r) => server.close(r)) };
}
