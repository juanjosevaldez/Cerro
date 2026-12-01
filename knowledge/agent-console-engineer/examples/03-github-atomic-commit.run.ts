// Example 3: Approve -> one atomic commit on main via the Git data API, fast-forward only,
// with stale-proposal detection. A local mock implements the five documented endpoints.
import assert from "node:assert/strict";
import { startMock, json } from "./mock-server.ts";

// --- mock GitHub with an in-memory branch ---
const state = { head: "c1", commits: new Map([["c1", { tree: "t1", parents: [] as string[] }]]),
  trees: new Map<string, Record<string, string>>([["t1", { "src/a.ts": "A1", "src/b.ts": "B1" }]]), n: 1 };
const gh = await startMock((req, res) => {
  const auth = req.headers.authorization;
  if (auth !== "Bearer github_pat_TEST") return json(res, 401, { message: "Bad credentials" });
  const u = req.url.replace("/repos/juanjosevaldez/Cerro", "");
  if (req.method === "GET" && u === "/git/ref/heads/main") return json(res, 200, { ref: "refs/heads/main", object: { sha: state.head, type: "commit" } });
  if (req.method === "GET" && u.startsWith("/git/commits/")) { const c = state.commits.get(u.split("/").pop()!)!; return json(res, 200, { sha: u.split("/").pop(), tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }); }
  if (req.method === "GET" && u.startsWith("/compare/")) {
    const [base, head] = u.slice(9).split("...");
    const a = state.trees.get(state.commits.get(base)!.tree)!, b = state.trees.get(state.commits.get(head)!.tree)!;
    const files = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]).map((filename) => ({ filename }));
    return json(res, 200, { files });
  }
  if (req.method === "POST" && u === "/git/trees") {
    const base = { ...state.trees.get(req.body.base_tree)! };
    for (const e of req.body.tree) { if (e.sha === null) delete base[e.path]; else base[e.path] = e.content; }
    const sha = `t${++state.n}`; state.trees.set(sha, base); return json(res, 201, { sha });
  }
  if (req.method === "POST" && u === "/git/commits") {
    const sha = `c${++state.n}`; state.commits.set(sha, { tree: req.body.tree, parents: req.body.parents });
    return json(res, 201, { sha, html_url: `https://github.com/juanjosevaldez/Cerro/commit/${sha}` });
  }
  if (req.method === "PATCH" && u === "/git/refs/heads/main") {
    const parent = state.commits.get(req.body.sha)!.parents[0];
    if (!req.body.force && parent !== state.head) return json(res, 422, { message: "Update is not a fast forward" });
    state.head = req.body.sha; return json(res, 200, { object: { sha: state.head } });
  }
  json(res, 404, { message: "Not Found" });
});

// --- the approve function's commit code ---
type Proposal = { id: string; title: string; summary: string; baseCommitSha: string; files: { path: string; content: string | null }[] };
async function api(path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${gh.url}/repos/juanjosevaldez/Cerro${path}`, {
    method: init.method ?? "GET",
    headers: { authorization: "Bearer github_pat_TEST", accept: "application/vnd.github+json", "x-github-api-version": "2026-03-10",
      ...(init.body ? { "content-type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
}

async function commitProposal(p: Proposal): Promise<{ status: "committed"; sha: string; url: string } | { status: "stale"; changed: string[] }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = (await api("/git/ref/heads/main")).body.object.sha as string;
    if (head !== p.baseCommitSha) {
      const changed = ((await api(`/compare/${p.baseCommitSha}...${head}`)).body.files as { filename: string }[]).map((f) => f.filename);
      const overlap = p.files.map((f) => f.path).filter((x) => changed.includes(x));
      if (overlap.length) return { status: "stale", changed: overlap };   // someone changed the same files: re-propose
    }
    const baseTree = (await api(`/git/commits/${head}`)).body.tree.sha;
    const tree = (await api("/git/trees", { method: "POST", body: { base_tree: baseTree,
      tree: p.files.map((f) => f.content === null ? { path: f.path, mode: "100644", type: "blob", sha: null }
                                                   : { path: f.path, mode: "100644", type: "blob", content: f.content }) } })).body.sha;
    const commit = (await api("/git/commits", { method: "POST", body: {
      message: `agent(beach-conditions-analyst): ${p.title}\n\n${p.summary}\n\nProposal: ${p.id}\nApproved via Agent Console`,
      tree, parents: [head] } })).body;
    const upd = await api("/git/refs/heads/main", { method: "PATCH", body: { sha: commit.sha, force: false } });
    if (upd.status === 200) return { status: "committed", sha: commit.sha, url: commit.html_url };
    // 422 = not a fast-forward (main moved between our reads): loop once more.
  }
  return { status: "stale", changed: [] };
}

// 1) Happy path: two files, one commit, main fast-forwards.
const r1 = await commitProposal({ id: "p_1", title: "Tune UV advice", summary: "Round UV", baseCommitSha: "c1",
  files: [{ path: "src/a.ts", content: "A2" }, { path: "docs/notes.md", content: "N" }] });
assert.equal(r1.status, "committed");
assert.equal(state.head, (r1 as any).sha);
assert.deepEqual(state.trees.get(state.commits.get(state.head)!.tree), { "src/a.ts": "A2", "src/b.ts": "B1", "docs/notes.md": "N" });

// 2) Proposal based on c1 touching src/a.ts, but main already changed src/a.ts -> stale, nothing written.
const before = state.head;
const r2 = await commitProposal({ id: "p_2", title: "Other edit", summary: "", baseCommitSha: "c1", files: [{ path: "src/a.ts", content: "A3" }] });
assert.deepEqual(r2, { status: "stale", changed: ["src/a.ts"] });
assert.equal(state.head, before);

// 3) Based on c1 but touching an untouched file -> safe to apply on top of the new head; delete works too.
const r3 = await commitProposal({ id: "p_3", title: "Remove b", summary: "", baseCommitSha: "c1", files: [{ path: "src/b.ts", content: null }] });
assert.equal(r3.status, "committed");
assert.ok(!("src/b.ts" in state.trees.get(state.commits.get(state.head)!.tree)!));
assert.equal(state.commits.get(state.head)!.parents[0], before);      // linear history, no force

await gh.close();
console.log("ok: atomic commit, stale detection, fast-forward only;", (r1 as any).url);
