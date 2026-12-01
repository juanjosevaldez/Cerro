// Example 3: a small fetch wrapper with timeout, one retry for network/5xx errors, no retry for 400,
// and a 30-minute cache that also serves stale data when offline. Uses a fake fetch and a fake clock.
import assert from "node:assert/strict";

type Clock = () => number;
type CacheEntry = { at: number; body: unknown };

export function createClient(fetchFn: typeof fetch, now: Clock, ttlMs = 30 * 60_000) {
  const cache = new Map<string, CacheEntry>();
  async function once(url: string): Promise<Response> {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try { return await fetchFn(url, { signal: ac.signal }); } finally { clearTimeout(timer); }
  }
  return async function get(url: string): Promise<{ body: unknown; stale: boolean; ageMin: number }> {
    const hit = cache.get(url);
    if (hit && now() - hit.at < ttlMs) return { body: hit.body, stale: false, ageMin: Math.round((now() - hit.at) / 60_000) };
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await once(url);
        if (res.status === 400) {
          const err = (await res.json()) as { reason?: string };
          throw Object.assign(new Error(`bad request: ${err.reason}`), { noRetry: true });
        }
        if (res.status >= 500) throw new Error(`server ${res.status}`);
        const body = await res.json();
        cache.set(url, { at: now(), body });
        return { body, stale: false, ageMin: 0 };
      } catch (e: any) {
        if (e.noRetry || attempt === 2) {
          if (hit && !e.noRetry) return { body: hit.body, stale: true, ageMin: Math.round((now() - hit.at) / 60_000) };
          throw e;
        }
      }
    }
    throw new Error("unreachable");
  };
}

// --- demonstration with a scripted fake fetch ---
let t = 0;
const calls: string[] = [];
let script: Array<() => Response> = [];
const fakeFetch = (async (url: string) => {
  calls.push(url);
  const next = script.shift();
  if (!next) throw new TypeError("network down");
  return next();
}) as unknown as typeof fetch;
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const get = createClient(fakeFetch, () => t);
const U = "https://api.open-meteo.com/v1/forecast?latitude=25.78&longitude=-80.13";

// 1) 503 then 200 -> one retry succeeds.
script = [json(503, {}), json(200, { ok: 1 })];
assert.deepEqual((await get(U)).body, { ok: 1 });
assert.equal(calls.length, 2);

// 2) Within 30 min -> served from cache, no network call.
t += 10 * 60_000;
assert.equal((await get(U)).ageMin, 10);
assert.equal(calls.length, 2);

// 3) After 30 min and network down twice -> stale cache returned and labelled.
t += 25 * 60_000;
script = [];
const stale = await get(U);
assert.equal(stale.stale, true);
assert.equal(stale.ageMin, 35);
assert.equal(calls.length, 4);

// 4) HTTP 400 -> no retry, reason surfaced.
script = [json(400, { error: true, reason: "Forecast days is invalid. Allowed range 0 to 16. Given 20." })];
await assert.rejects(get(U + "&forecast_days=20"), /Allowed range 0 to 16/);
assert.equal(calls.length, 5);

console.log("ok: retry once on 5xx, cache 30 min, stale fallback offline, no retry on 400");
