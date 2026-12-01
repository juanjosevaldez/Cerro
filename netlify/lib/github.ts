// GitHub REST client for the console (Rafael, agent-console-engineer). Fine-grained PAT (D5), one repo.
// Reads use the Contents and Trees APIs; Approve makes ONE atomic commit with the Git Data API and a
// fast-forward-only ref update (D3). See knowledge/agent-console-engineer/docs/github-contents-and-git-data.md.
import { config, ConfigError } from "./env.ts";

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function token(): string {
  const t = process.env.GITHUB_TOKEN;
  if (!t) throw new ConfigError("GITHUB_TOKEN is not set");
  return t;
}

/** Per-request cap, so one slow GitHub call can't push a function past Netlify's 60 s stop. */
export const GITHUB_TIMEOUT_MS = 8_000;
type Init = { method?: string; body?: unknown; signal?: AbortSignal };

async function api<T>(path: string, init: Init = {}): Promise<{ status: number; body: T }> {
  const timeout = AbortSignal.timeout(GITHUB_TIMEOUT_MS);
  const res = await fetch(`${config.githubApiUrl()}/repos/${config.githubRepo()}${path}`, {
    method: init.method ?? "GET",
    headers: {
      authorization: `Bearer ${token()}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2026-03-10",
      "user-agent": "beach-day-agent-console",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    redirect: "error",
  });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function ok<T>(path: string, init?: Init): Promise<T> {
  const r = await api<T>(path, init);
  if (r.status >= 300) throw new GitHubError(r.status, `GitHub ${init?.method ?? "GET"} ${path.split("?")[0]} -> ${r.status}`);
  return r.body;
}

export async function headSha(branch = config.githubBranch(), signal?: AbortSignal): Promise<string> {
  const b = await ok<{ object: { sha: string } }>(`/git/ref/heads/${branch}`, { signal });
  return b.object.sha;
}

/** File text at a commit, or null when it doesn't exist. Files over 1 MB are not supported. */
export async function readFileAt(path: string, ref: string, signal?: AbortSignal): Promise<string | null> {
  const r = await api<{ content?: string; encoding?: string; type?: string; size?: number }>(`/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`, { signal });
  if (r.status === 404) return null;
  if (r.status >= 300) throw new GitHubError(r.status, `GitHub contents -> ${r.status}`);
  if (r.body.type !== "file" || r.body.encoding !== "base64" || typeof r.body.content !== "string") throw new GitHubError(422, "not a regular file");
  return Buffer.from(r.body.content, "base64").toString("utf8");
}

export async function listFiles(prefix: string, ref: string, signal?: AbortSignal, max = 300): Promise<string[]> {
  const commit = await ok<{ tree: { sha: string } }>(`/git/commits/${ref}`, { signal });
  const tree = await ok<{ tree: { path: string; type: string }[]; truncated?: boolean }>(`/git/trees/${commit.tree.sha}?recursive=1`, { signal });
  return tree.tree.filter((e) => e.type === "blob" && e.path.startsWith(prefix)).map((e) => e.path).slice(0, max);
}

/**
 * Stuck-approve recovery: walk first parents from the branch head back to `baseCommitSha` (at most
 * `maxSteps` commits) looking for one whose message has the line `Proposal: <id>`. Approve commits are
 * linear fast-forwards, so first parents are enough.
 */
export async function findProposalCommit(proposalId: string, baseCommitSha: string, maxSteps = 50): Promise<{ sha: string; url: string } | null> {
  const repo = config.githubRepo();
  let sha = await headSha();
  const line = new RegExp(`^Proposal: ${proposalId.replace(/[^a-z0-9_-]/gi, "")}$`, "m");
  for (let i = 0; i < maxSteps && sha !== baseCommitSha; i++) {
    const c = await ok<{ sha: string; message?: string; html_url?: string; parents?: { sha: string }[] }>(`/git/commits/${sha}`);
    if (typeof c.message === "string" && line.test(c.message)) return { sha, url: c.html_url ?? `https://github.com/${repo}/commit/${sha}` };
    const parent = c.parents?.[0]?.sha;
    if (!parent) break;
    sha = parent;
  }
  return null;
}

export type CommitFile = { path: string; content: string | null; /** Text at baseCommitSha (null = did not exist). */ before: string | null };
export type CommitResult = { status: "committed"; sha: string; url: string } | { status: "stale"; changed: string[] };

/**
 * Paths whose text at `head` differs from what the proposal was based on. Compares contents directly
 * instead of the compare API's file list, which GitHub caps for large comparisons, so nothing is missed.
 */
export async function changedSince(files: CommitFile[], head: string): Promise<string[]> {
  const out: string[] = [];
  for (const f of files) if ((await readFileAt(f.path, head)) !== f.before) out.push(f.path);
  return out;
}

export async function commitFiles(p: { baseCommitSha: string; message: string; files: CommitFile[] }): Promise<CommitResult> {
  const branch = config.githubBranch();
  for (let attempt = 0; attempt < 2; attempt++) {
    const head = await headSha(branch);
    if (head !== p.baseCommitSha) {
      const overlap = await changedSince(p.files, head);
      if (overlap.length) return { status: "stale", changed: overlap };
    }
    const baseTree = (await ok<{ tree: { sha: string } }>(`/git/commits/${head}`)).tree.sha;
    const tree = await ok<{ sha: string }>("/git/trees", { method: "POST", body: {
      base_tree: baseTree,
      tree: p.files.map((f) => f.content === null
        ? { path: f.path, mode: "100644", type: "blob", sha: null }
        : { path: f.path, mode: "100644", type: "blob", content: f.content }),
    } });
    const commit = await ok<{ sha: string; html_url: string }>("/git/commits", { method: "POST", body: { message: p.message, tree: tree.sha, parents: [head] } });
    const upd = await api<unknown>(`/git/refs/heads/${branch}`, { method: "PATCH", body: { sha: commit.sha, force: false } });
    if (upd.status === 200) return { status: "committed", sha: commit.sha, url: commit.html_url };
    if (upd.status !== 422 && upd.status !== 409) throw new GitHubError(upd.status, `GitHub update ref -> ${upd.status}`);
    // 422/409: main moved between our reads (not a fast-forward); try once more on the new head.
  }
  return { status: "stale", changed: [] };
}
