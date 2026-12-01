// Proposals: created by the propose_change tool, reviewed as a diff, committed only on Approve.
import { randomUUID } from "node:crypto";
import { checkWritePath, LIMITS } from "./allowlist.ts";
import { store } from "./store.ts";
import { proposalFooter } from "./github.ts";

export type ProposalFile = { path: string; action: "create" | "update" | "delete"; content: string | null; before: string | null };
export type Proposal = {
  id: string; agent: string; title: string; summary: string; files: ProposalFile[];
  baseCommitSha: string; status: "pending" | "approving" | "committed" | "rejected" | "stale" | "expired";
  createdAt: number; createdBy: string; commitSha?: string; commitUrl?: string; staleFiles?: string[];
  /** When the current approve attempt started (ms). An `approving` proposal older than APPROVING_STUCK_MS is re-checked. */
  approvingAt?: number;
};
export type ProposalInput = { title: unknown; summary: unknown; files: unknown };

export const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;
/** An approve can run at most 60 s (Netlify), so `approving` older than 2 minutes means that function died. */
export const APPROVING_STUCK_MS = 2 * 60 * 1000;
export const ID_RE = /^p_[0-9a-f-]{36}$/;
export const newProposalId = () => `p_${randomUUID()}`;

/** Shape, size and allow-list validation. Used at proposal time and again at approval. */
export function validateProposalInput(input: ProposalInput): { ok: true; title: string; summary: string; files: { path: string; action: ProposalFile["action"]; content: string | null }[] } | { ok: false; error: string } {
  const { title, summary, files } = input;
  if (typeof title !== "string" || !title.trim() || title.length > LIMITS.maxTitle) return { ok: false, error: "title must be 1-120 characters" };
  if (typeof summary !== "string" || summary.length > LIMITS.maxSummary) return { ok: false, error: "summary must be at most 2000 characters" };
  if (!Array.isArray(files) || files.length === 0 || files.length > LIMITS.maxFiles) return { ok: false, error: `files must have 1-${LIMITS.maxFiles} entries` };
  const seen = new Set<string>();
  const out: { path: string; action: ProposalFile["action"]; content: string | null }[] = [];
  const rejected: string[] = [];
  for (const f of files as { path?: unknown; action?: unknown; content?: unknown }[]) {
    if (!f || typeof f !== "object") return { ok: false, error: "each file must be an object" };
    const check = checkWritePath(f.path);
    if (!check.ok) { rejected.push(`${String(f.path)} (${check.why})`); continue; }
    const path = f.path as string;
    if (seen.has(path)) return { ok: false, error: `duplicate path ${path}` };
    seen.add(path);
    if (f.action !== "create" && f.action !== "update" && f.action !== "delete") return { ok: false, error: `bad action for ${path}` };
    if (f.action === "delete") { out.push({ path, action: "delete", content: null }); continue; }
    if (typeof f.content !== "string") return { ok: false, error: `content required for ${path}` };
    if (Buffer.byteLength(f.content, "utf8") > LIMITS.maxFileBytes) return { ok: false, error: `${path} is larger than 100 KB` };
    // UTF-8 text only: a lone surrogate would be stored as U+FFFD, so the committed file would not equal the
    // proposal and stuck-approve recovery's content check could not recognise its own commit.
    if (Buffer.from(f.content, "utf8").toString("utf8") !== f.content) return { ok: false, error: `${path} is not valid UTF-8 text` };
    out.push({ path, action: f.action, content: f.content });
  }
  if (rejected.length) return { ok: false, error: `Rejected paths (not allowed): ${rejected.join(", ")}` };
  return { ok: true, title: title.trim(), summary, files: out };
}

export async function saveNewProposal(p: Proposal): Promise<void> {
  const etag = await store("proposals").set(p.id, p, { onlyIfNew: true });
  if (etag === null) throw new Error("proposal id collision");
}

export async function getProposal(id: string) {
  if (!ID_RE.test(id)) return null;
  return store("proposals").get<Proposal>(id);
}

export async function updateProposal(p: Proposal, etag: string): Promise<string | null> {
  return store("proposals").set(p.id, p, { onlyIfMatch: etag });
}

export function publicProposal(p: Proposal) {
  return { id: p.id, agent: p.agent, title: p.title, summary: p.summary, status: p.status, createdAt: p.createdAt,
    baseCommitSha: p.baseCommitSha, commitSha: p.commitSha, commitUrl: p.commitUrl, staleFiles: p.staleFiles,
    files: p.files.map((f) => ({ path: f.path, action: f.action, before: f.before, after: f.content })) };
}

export async function audit(event: string, data: Record<string, unknown>): Promise<void> {
  try { await store("audit").set(`${new Date().toISOString()}-${randomUUID().slice(0, 8)}`, { event, ...data }, { onlyIfNew: true }); }
  catch { console.error("audit write failed", event); }
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Git trailers (Co-authored-by:, Signed-off-by:, …) would attribute the public commit to someone; drop them.
// Leading whitespace and Unicode hyphens (U+2010-U+2015) are caught too (m1).
export const TRAILER_RE = /^[ \t]*[A-Za-z][A-Za-z \t\u2010-\u2015-]*by[ \t]*:.*$/gim;
// Lines that imitate our own closing block. Stuck-approve recovery reads that block, so a model-written
// summary must never be able to claim another proposal's id (B1a).
export const RESERVED_RE = /^[ \t]*(proposal[ \t]*:|approved via agent console).*$/gim;
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(EMAIL_RE, "[email removed]");

/**
 * Public commit message for an approved proposal (github-commits-api skill). Model-written title and summary
 * are untrusted: one-line title, no control characters, no email addresses, no trailers, no reserved lines.
 * Who approved is kept only in the audit store (user id), never in the public history.
 */
export function commitMessage(p: Pick<Proposal, "id" | "agent" | "title" | "summary">): string {
  const title = clean(p.title).replace(/\s+/g, " ").trim().slice(0, 120);
  const summary = clean(p.summary).replace(TRAILER_RE, "").replace(RESERVED_RE, "").replace(/\n{3,}/g, "\n\n").trim();
  return `agent(${p.agent}): ${title}\n\n${summary ? `${summary}\n\n` : ""}${proposalFooter(p.id).trimStart()}`;
}
