// GitHub REST client for the console (Rafael, agent-console-engineer). Fine-grained PAT (D5), one repo.
// Reads use the Contents and Trees APIs; Approve makes ONE atomic commit with the Git Data API and a
// fast-forward-only ref update (D3). See knowledge/agent-console-engineer/docs/github-contents-and-git-data.md.
import { config, ConfigError } from "./env.ts";

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/**
 * The ref update was sent, but we can't tell whether GitHub applied it (network error, timeout, or a status
 * other than 200/409/422). `main` may already point at the commit, so the proposal must stay `approving`
 * until stuck-approve recovery settles it; it must never go back to `pending` (M1).
 */
export class RefUpdateUnknownError extends GitHubError {
  constructor(status: number) { super(status, `GitHub update ref -> ${status || "no response"} (outcome unknown)`); }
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

/** Overall cap for one recovery walk plus its content check, well inside Netlify's 60 s (m2). */
export const RECOVERY_TIMEOUT_MS = 30_000;

/** The fixed closing block `commitMessage()` writes. Only the end of a message counts (B1b). */
export const proposalFooter = (proposalId: string) => `\n\nProposal: ${proposalId}\nApproved via Agent Console`;

export type RecoveryLookup =
  | { status: "found"; sha: string; url: string }
  /** Walked first parents from head all the way to baseCommitSha: no commit for this proposal is on main. */
  | { status: "absent" }
  /** Gave up (step cap, or no parent before reaching the base): we cannot prove absence. */
  | { status: "inconclusive" };

/**
 * Stuck-approve recovery: walk first parents from the branch head back to `baseCommitSha` (at most
 * `maxSteps` commits) looking for this proposal's commit. Approve commits are linear fast-forwards, so first
 * parents are enough. A commit counts only if (B1) its message ENDS with the proposal's fixed closing block
 * and every proposed file has exactly the proposed text in it. A message match without the content is logged
 * and skipped, and the walk goes on. "absent" is returned only when the walk actually reached the base.
 * The whole walk shares one RECOVERY_TIMEOUT_MS deadline (m2).
 */
export async function findProposalCommit(
  proposalId: string, baseCommitSha: string, files: { path: string; content: string | null }[],
  opts: { maxSteps?: number; signal?: AbortSignal } = {},
): Promise<RecoveryLookup> {
  const repo = config.githubRepo();
  const deadline = AbortSignal.timeout(RECOVERY_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, deadline]) : deadline;
  const footer = proposalFooter(proposalId);
  let sha = await headSha(config.githubBranch(), signal);
  for (let i = 0; i < (opts.maxSteps ?? 50); i++) {
    if (sha === baseCommitSha) return { status: "absent" };
    const c = await ok<{ sha: string; message?: string; html_url?: string; parents?: { sha: string }[] }>(`/git/commits/${sha}`, { signal });
    if (typeof c.message === "string" && c.message.trimEnd().endsWith(footer)) {
      if (await filesMatchAt(files, sha, signal)) return { status: "found", sha, url: c.html_url ?? `https://github.com/${repo}/commit/${sha}` };
      console.error("approve recovery: proposal line without matching content", { commit: sha });
    }
    const parent = c.parents?.[0]?.sha;
    if (!parent) return { status: "inconclusive" };
    sha = parent;
  }
  return sha === baseCommitSha ? { status: "absent" } : { status: "inconclusive" };
}
/** True when every proposed file has exactly the proposed text at `sha` (null content = file absent). */
export async function filesMatchAt(files: { path: string; content: string | null }[], sha: string, signal?: AbortSignal): Promise<boolean> {
  for (const f of files) if ((await readFileAt(f.path, sha, signal)) !== f.content) return false;
  return true;
}

export type CommitFile ={ path: string; content: string | null; /** Text at baseCommitSha (null = did not exist). */ before: string | null };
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
    // Everything above only creates unreferenced objects. From the PATCH on, main may move even if we
    // never see the answer, so anything but a definite 200/409/422 is "unknown", not "failed" (M1).
    let upd: { status: number };
    try { upd = await api<unknown>(`/git/refs/heads/${branch}`, { method: "PATCH", body: { sha: commit.sha, force: false } }); }
    catch { throw new RefUpdateUnknownError(0); }
    if (upd.status === 200) return { status: "committed", sha: commit.sha, url: commit.html_url };
    if (upd.status !== 422 && upd.status !== 409) throw new RefUpdateUnknownError(upd.status);
    // 422/409: GitHub refused it (not a fast-forward: main moved between our reads); try once more on the new head.
  }
  return { status: "stale", changed: [] };
}
