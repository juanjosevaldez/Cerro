// Key-value state: Netlify Blobs (strong consistency) in production, an in-memory map in test mode.
// Compare-and-set via ETags (onlyIfMatch / onlyIfNew), as in knowledge/netlify-engineer/examples/03.
import { getStore } from "@netlify/blobs";
import { isTestMode } from "./env.ts";

export type StoreName = "ratelimit" | "proposals" | "audit";
export type Entry<T> = { data: T; etag: string };
export interface KV {
  get<T>(key: string): Promise<Entry<T> | null>;
  /** Returns the new etag, or null when the condition failed. */
  set<T>(key: string, value: T, cond?: { onlyIfMatch?: string; onlyIfNew?: boolean }): Promise<string | null>;
}

const memory = new Map<string, Map<string, { data: string; etag: string }>>();
let counter = 0;

function memoryStore(name: string): KV {
  if (!memory.has(name)) memory.set(name, new Map());
  const m = memory.get(name)!;
  return {
    async get<T>(key: string) {
      const e = m.get(key);
      return e ? { data: JSON.parse(e.data) as T, etag: e.etag } : null;
    },
    async set<T>(key: string, value: T, cond: { onlyIfMatch?: string; onlyIfNew?: boolean } = {}) {
      const cur = m.get(key);
      if (cond.onlyIfNew && cur) return null;
      if (cond.onlyIfMatch !== undefined && cur?.etag !== cond.onlyIfMatch) return null;
      const etag = `"m${++counter}"`;
      m.set(key, { data: JSON.stringify(value), etag });
      return etag;
    },
  };
}

function blobsStore(name: string): KV {
  const s = getStore({ name, consistency: "strong" });
  return {
    async get<T>(key: string) {
      const r = await s.getWithMetadata(key, { type: "json" });
      return r ? { data: r.data as T, etag: r.etag ?? "" } : null;
    },
    async set<T>(key: string, value: T, cond: { onlyIfMatch?: string; onlyIfNew?: boolean } = {}) {
      const r = await s.setJSON(key, value, cond.onlyIfNew ? { onlyIfNew: true } : cond.onlyIfMatch ? { onlyIfMatch: cond.onlyIfMatch } : {});
      return r.modified ? (r.etag ?? "") : null;
    },
  };
}

export function store(name: StoreName): KV {
  return isTestMode() ? memoryStore(name) : blobsStore(name);
}

/** Test helper: wipe the in-memory stores. */
export function resetMemoryStores(): void { memory.clear(); }

/** Atomic increment with retries; returns the new value. */
export async function increment(kv: KV, key: string, by: number): Promise<number> {
  for (let i = 0; i < 5; i++) {
    const cur = await kv.get<number>(key);
    const next = (cur?.data ?? 0) + by;
    const ok = cur ? await kv.set(key, next, { onlyIfMatch: cur.etag }) : await kv.set(key, next, { onlyIfNew: true });
    if (ok !== null) return next;
  }
  throw new Error("counter contention");
}
