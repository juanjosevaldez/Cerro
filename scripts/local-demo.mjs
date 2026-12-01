// Local run of the built site plus the real Netlify Function handlers, against local mocks.
// Why not `netlify dev`: it needs a linked site and network access we don't have here; this server imports
// the same handlers (netlify/functions/*.mts) and calls them with (Request, Context) as Netlify does.
// It applies the netlify.toml headers and dist/_headers CSP to static files, like Netlify.
// Usage: npm run build:local && node scripts/local-demo.mjs   ->  http://localhost:8888
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { parse as parseToml } from "smol-toml";
import { startMocks, MOCK_ANTHROPIC_KEY, MOCK_GITHUB_TOKEN } from "./mock-upstreams.mjs";

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8" };

export async function startLocal({ port = 8888, mocksPort = 54321 } = {}) {
  const mocks = await startMocks(mocksPort);
  Object.assign(process.env, {
    BEACHDAY_TEST_MODE: "1",
    SUPABASE_URL: mocks.url, SUPABASE_ANON_KEY: "mock-anon-key",
    ANTHROPIC_API_KEY: MOCK_ANTHROPIC_KEY, ANTHROPIC_BASE_URL: mocks.url,
    GITHUB_TOKEN: MOCK_GITHUB_TOKEN, GITHUB_API_URL: mocks.url, GITHUB_REPO: "juanjosevaldez/Cerro", GITHUB_BRANCH: "main",
    AGENT_DAILY_BUDGET_USD: "5",
  });
  const fnDir = join(root, "netlify/functions");
  const routes = [];
  for (const f of readdirSync(fnDir).filter((n) => n.endsWith(".mts"))) {
    const mod = await import(join(fnDir, f));
    const paths = [mod.config.path].flat();
    for (const path of paths) {
      const re = new RegExp("^" + path.replace(/:([a-z]+)/g, "(?<$1>[^/]+)") + "$");
      routes.push({ re, handler: mod.default, method: mod.config.method });
    }
  }
  const toml = parseToml(readFileSync(join(root, "netlify.toml"), "utf8"));
  const csp = /Content-Security-Policy: (.*)/.exec(readFileSync(join(dist, "_headers"), "utf8"))[1];
  const staticHeaders = (p) => {
    const h = { "content-security-policy": csp };
    for (const rule of toml.headers ?? []) {
      const pat = new RegExp("^" + rule.for.replace(/\*/g, ".*") + "$");
      if (pat.test(p)) for (const [k, v] of Object.entries(rule.values)) h[k.toLowerCase()] = v;
    }
    return h;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname.startsWith("/api/")) {
      const route = routes.find((r) => r.re.test(url.pathname));
      if (!route) { res.writeHead(404); return res.end(); }
      const chunks = []; for await (const c of req) chunks.push(c);
      const request = new Request(url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
      const pending = [];
      const ctx = { ip: req.socket.remoteAddress, requestId: crypto.randomUUID(), params: route.re.exec(url.pathname).groups ?? {}, waitUntil: (p) => pending.push(p) };
      const response = await route.handler(request, ctx);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) for await (const chunk of response.body) res.write(chunk);
      res.end();
      await Promise.allSettled(pending);
      return;
    }
    let p = normalize(decodeURIComponent(url.pathname));
    if (p.includes("..")) { res.writeHead(400); return res.end(); }
    let file = join(dist, p);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) { res.writeHead(404, { "content-type": "text/html; charset=utf-8", ...staticHeaders(p) }); return res.end("<h1>Not found</h1>"); }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", ...staticHeaders(p) });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return { url: `http://localhost:${port}`, mocks, close: async () => { await new Promise((r) => server.close(() => r())); await mocks.close(); } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startLocal({ port: Number(process.env.PORT ?? 8888) });
  console.log(`Beach Day (local, mocked upstreams) on ${s.url}\nSign in to /console/ with admin@example.test / correct-horse-battery`);
}
