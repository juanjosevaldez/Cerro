// Example 3: job and proposal state in Netlify Blobs with compare-and-set (onlyIfMatch) and
// create-once (onlyIfNew), plus an idempotent background job that survives Netlify's retries.
// FakeStore implements the documented subset of the @netlify/blobs store API so this runs offline;
// in a function use: const store = getStore({ name: "jobs", consistency: "strong" }).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

type SetOpts = { metadata?: Record<string, unknown>; onlyIfMatch?: string; onlyIfNew?: boolean };
class FakeStore {
  private m = new Map<string, { data: string; etag: string; metadata: Record<string, unknown> }>();
  async setJSON(key: string, value: unknown, o: SetOpts = {}) {
    if (Buffer.byteLength(key) > 600) throw new Error("key > 600 bytes");
    const cur = this.m.get(key);
    if (o.onlyIfNew && cur) return { modified: false, etag: cur.etag };
    if (o.onlyIfMatch !== undefined && cur?.etag !== o.onlyIfMatch) return { modified: false, etag: cur?.etag ?? "" };
    const etag = `"${randomUUID()}"`;
    this.m.set(key, { data: JSON.stringify(value), etag, metadata: o.metadata ?? {} });
    return { modified: true, etag };
  }
  async getWithMetadata(key: string, _o: { type: "json" }) {
    const cur = this.m.get(key);
    return cur ? { data: JSON.parse(cur.data), etag: cur.etag, metadata: cur.metadata } : null;
  }
}

/** Atomically move a record from one status to another; retries on concurrent writes. */
async function transition(store: FakeStore, key: string, from: string[], to: string, patch: Record<string, unknown> = {}) {
  for (let i = 0; i < 5; i++) {
    const cur = await store.getWithMetadata(key, { type: "json" });
    if (!cur) throw new Error("missing");
    if (!from.includes(cur.data.status)) return { changed: false, status: cur.data.status };
    const r = await store.setJSON(key, { ...cur.data, ...patch, status: to }, { onlyIfMatch: cur.etag });
    if (r.modified) return { changed: true, status: to };
  }
  throw new Error("too much contention");
}

const jobs = new FakeStore();
// Start: create once.
assert.equal((await jobs.setJSON("j/42", { status: "queued", attempt: 0 }, { onlyIfNew: true })).modified, true);
assert.equal((await jobs.setJSON("j/42", { status: "queued" }, { onlyIfNew: true })).modified, false);

// Background run (Netlify may retry after 1 and 2 minutes on error): must be idempotent.
async function runJob(key: string) {
  const claimed = await transition(jobs, key, ["queued", "running"], "running");
  if (!claimed.changed) return "skipped (" + claimed.status + ")";
  await transition(jobs, key, ["running"], "done", { result: "proposal p_7" });
  return "done";
}
assert.equal(await runJob("j/42"), "done");
assert.equal(await runJob("j/42"), "skipped (done)");     // a retry after success does nothing

// Approve is single-use even if the user double-clicks: only one of two concurrent attempts wins.
const props = new FakeStore();
await props.setJSON("p/p_7", { status: "pending" }, { onlyIfNew: true });
const [a, b] = await Promise.all([transition(props, "p/p_7", ["pending"], "approving"), transition(props, "p/p_7", ["pending"], "approving")]);
assert.deepEqual([a.changed, b.changed].sort(), [false, true]);
console.log("ok: create-once, idempotent background job, single-use approve");
