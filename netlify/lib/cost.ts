// Claude prices and per-day quotas (rate-limits-cost-control skill). Verify prices when changing models.
import { config } from "./env.ts";
import { increment, store, type KV } from "./store.ts";

/** USD per million tokens [input, output] (docs/04 §4.2, knowledge models table read 2026-12-01). */
export const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-fable-5-2": [8, 40],
};
/** Unknown model ids are charged at the most expensive known price, so the budget never under-counts. */
const MAX_PRICE: [number, number] = Object.values(PRICES).reduce((a, b) => (b[0] > a[0] ? b : a));

export type Usage = {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
  /** Server-side fallback (beta): one entry per attempt, each billed at its own model's rates. */
  iterations?: ({ model?: string | null } & Omit<Usage, "iterations">)[] | null;
};

function priced(model: string, u: Omit<Usage, "iterations">): number {
  const [inP, outP] = PRICES[model] ?? MAX_PRICE;
  // 5-minute cache writes cost 1.25x input, cache reads 0.1x input.
  const input = (u.input_tokens ?? 0) + 1.25 * (u.cache_creation_input_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0);
  return (input * inP + (u.output_tokens ?? 0) * outP) / 1_000_000;
}

/**
 * Cost of one response. With server-side fallback the top-level usage covers only the attempt that served
 * the message; `usage.iterations` is the per-attempt billing record (refusals and fallback guide), so sum it.
 */
export function costUsd(model: string, u: Usage): number {
  if (Array.isArray(u.iterations) && u.iterations.length) {
    return u.iterations.reduce((sum, it) => sum + priced(it.model ?? model, it), 0);
  }
  return priced(model, u);
}

export function tokensOf(u: Usage): number {
  const one = (x: Omit<Usage, "iterations">) => (x.input_tokens ?? 0) + (x.output_tokens ?? 0) + (x.cache_creation_input_tokens ?? 0) + (x.cache_read_input_tokens ?? 0);
  return Array.isArray(u.iterations) && u.iterations.length ? u.iterations.reduce((s, it) => s + one(it), 0) : one(u);
}

export const QUOTA = { chatsPerUserPerDay: 200, tokensPerUserPerDay: 5_000_000, proposalsPerDay: 20 };

/** UTC day key; quotas reset at 00:00 UTC. */
export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);

export async function checkChatQuota(userId: string): Promise<string | null> {
  const kv = store("ratelimit");
  const day = dayKey();
  const spent = (await kv.get<number>(`spend-microusd/${day}`))?.data ?? 0;
  if (spent / 1_000_000 >= config.dailyBudgetUsd()) return "Today's agent budget is used up. It resets at midnight UTC.";
  const tokens = (await kv.get<number>(`tokens/${userId}/${day}`))?.data ?? 0;
  if (tokens >= QUOTA.tokensPerUserPerDay) return "You've reached today's token limit. It resets at midnight UTC.";
  const n = await increment(kv, `chats/${userId}/${day}`, 1);
  if (n > QUOTA.chatsPerUserPerDay) return "You've reached today's chat limit. It resets at midnight UTC.";
  return null;
}

/** Spend counters are hot (every chat writes them), so retry harder than `increment`, with jitter (m4). */
const SPEND_RETRIES = 8;
const jitter = () => new Promise((r) => setTimeout(r, 20 + Math.random() * 80));   // 20-100 ms

async function bump(kv: KV, key: string, by: number): Promise<void> {
  for (let i = 0; i < SPEND_RETRIES; i++) {
    const cur = await kv.get<number>(key);
    const next = (cur?.data ?? 0) + by;
    const ok = cur ? await kv.set(key, next, { onlyIfMatch: cur.etag }) : await kv.set(key, next, { onlyIfNew: true });
    if (ok !== null) return;
    if (i < SPEND_RETRIES - 1) await jitter();
  }
  throw new Error("counter contention");
}

/**
 * Adds to the site-wide daily USD counter and the user's daily token counter. The two are independent:
 * a failure on one never skips the other. Never throws; a lost increment is logged with numbers only.
 */
export async function recordSpend(usd: number, userId?: string, tokens = 0): Promise<void> {
  const kv = store("ratelimit");
  const usdMicros = usd > 0 ? Math.ceil(usd * 1_000_000) : 0;
  let failed = false;
  if (usdMicros > 0) {
    try { await bump(kv, `spend-microusd/${dayKey()}`, usdMicros); } catch { failed = true; }
  }
  if (userId && tokens > 0) {
    try { await bump(kv, `tokens/${userId}/${dayKey()}`, tokens); } catch { failed = true; }
  }
  if (failed) console.error("spend not recorded", { usdMicros, tokens });
}

export async function takeProposalSlot(): Promise<boolean> {
  return (await increment(store("ratelimit"), `proposals/${dayKey()}`, 1)) <= QUOTA.proposalsPerDay;
}
