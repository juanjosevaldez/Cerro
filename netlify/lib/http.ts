// Every function sets its own security headers: Netlify does not apply netlify.toml headers to
// function responses (knowledge/netlify-engineer/docs/headers.md).
export const SECURITY_HEADERS: Record<string, string> = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "cross-origin-resource-policy": "same-origin",
};

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, "content-type": "application/json; charset=utf-8", ...extra },
  });
}

export const errors = {
  methodNotAllowed: () => json(405, { error: "method_not_allowed" }),
  badRequest: (detail = "invalid request") => json(400, { error: "bad_request", detail }),
  unauthorized: () => json(401, { error: "unauthorized" }, { "www-authenticate": "Bearer" }),
  forbidden: (code = "forbidden") => json(403, { error: code }),
  notFound: () => json(404, { error: "not_found" }),
  tooMany: (detail: string) => json(429, { error: "quota", detail }),
  server: () => json(500, { error: "server_error" }),
  unavailable: (detail = "not configured") => json(503, { error: "unavailable", detail }),
};

/**
 * Defence in depth on state-changing requests. Auth is a bearer token from JS (never a cookie), so a
 * cross-site form or fetch can't carry it; and no function sends CORS headers, so the browser blocks the
 * preflight a cross-origin `Authorization` header needs. On top of that: Fetch Metadata, then Origin.
 */
export function originAllowed(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return false;
  const allowed = new Set<string>([new URL(req.url).origin]);
  for (const v of [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.CONSOLE_ALLOWED_ORIGIN]) {
    if (v) { try { allowed.add(new URL(v).origin); } catch { /* ignore malformed */ } }
  }
  return allowed.has(origin);
}

/** Parse a JSON body of at most `maxBytes` UTF-8 bytes (checked on the declared length and the real one). */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw new RangeError("body too large");
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new RangeError("body too large");
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buf));
}

/** Minimal shape of the Netlify Context we use (the real one comes from @netlify/functions). */
export type Ctx = { ip?: string; requestId?: string; params?: Record<string, string>; waitUntil?: (p: Promise<unknown>) => void };
