// Every function sets its own security headers: Netlify does not apply netlify.toml headers to
// function responses (knowledge/netlify-engineer/docs/headers.md).
export const SECURITY_HEADERS: Record<string, string> = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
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

/** Defence in depth on state-changing requests (auth is a bearer token, so CSRF is already unlikely). */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set<string>([new URL(req.url).origin]);
  for (const v of [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.CONSOLE_ALLOWED_ORIGIN]) {
    if (v) { try { allowed.add(new URL(v).origin); } catch { /* ignore malformed */ } }
  }
  return allowed.has(origin);
}

export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new RangeError("body too large");
  return JSON.parse(text);
}

/** Minimal shape of the Netlify Context we use (the real one comes from @netlify/functions). */
export type Ctx = { ip?: string; requestId?: string; params?: Record<string, string>; waitUntil?: (p: Promise<unknown>) => void };
