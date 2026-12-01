// Claude prices and per-day quotas (rate-limits-cost-control skill). Verify prices when changing models.
import { config } from "./env.ts";
import { increment, store } from "./store.ts";

/** USD per million tokens [input, output] (docs/04 §4.2, models overview read 2026-12-01). */
export const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

export type Usage = { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

export function costUsd(model: string, u: Usage): number {
  const [inP, outP] = PRICES[model] ?? PRICES["claude-opus-5-5"];
  const input = (u.input_tokens ?? 0) + 1.25 * (u.cache_creation_input_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0);
  return (input * inP + (u.output_tokens ?? 0) * outP) / 1_000_000;
}

export const QUOTA = { chatsPerUserPerDay: 200, proposalsPerDay: 20 };

/** UTC day key; quotas reset at 00:00 UTC. */
export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);

export async function checkChatQuota(userId: string): Promise<string | null> {
  const kv = store("ratelimit");
  const day = dayKey();
  const spent = (await kv.get<number>(`spend-microusd/${day}`))?.data ?? 0;
  if (spent / 1_000_000 >= config.dailyBudgetUsd()) return "Today's agent budget is used up. It resets at midnight UTC.";
  const n = await increment(kv, `chats/${userId}/${day}`, 1);
  if (n > QUOTA.chatsPerUserPerDay) return "You've reached today's chat limit. It resets at midnight UTC.";
  return null;
}

export async function recordSpend(usd: number): Promise<void> {
  if (usd > 0) await increment(store("ratelimit"), `spend-microusd/${dayKey()}`, Math.ceil(usd * 1_000_000));
}

export async function takeProposalSlot(): Promise<boolean> {
  return (await increment(store("ratelimit"), `proposals/${dayKey()}`, 1)) <= QUOTA.proposalsPerDay;
}
