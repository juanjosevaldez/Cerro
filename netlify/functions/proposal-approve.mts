// POST /api/proposals/:id/approve — re-validate, then ONE atomic commit on main (D3), fast-forward only.
// Single use: the status moves pending -> approving with an ETag compare-and-set before any GitHub write.
// Step-up: Approve deploys to production, so it needs a sign-in within 15 minutes (401 reauth_required).
// Netlify rate-limit rule 2 of 2 (Free plan, D4): 10 requests per 60 s per IP.
import type { Config, Context } from "@netlify/functions";
import { requireRecentAdmin } from "../lib/auth.ts";
import { errors, json, originAllowed } from "../lib/http.ts";
import { APPROVING_STUCK_MS, audit, commitMessage, getProposal, PROPOSAL_TTL_MS, publicProposal, updateProposal, validateProposalInput, type Proposal } from "../lib/proposals.ts";
import { commitFiles, findProposalCommit, type CommitResult } from "../lib/github.ts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return errors.methodNotAllowed();
  if (!originAllowed(req)) return errors.forbidden("bad_origin");
  const admin = await requireRecentAdmin(req);
  if (admin instanceof Response) return admin;
  if (!process.env.GITHUB_TOKEN) return errors.unavailable("GitHub is not configured");

  const found = await getProposal(context.params?.id ?? "");
  if (!found) return errors.notFound();
  let p: Proposal = found.data;
  let current = found.etag;

  // Stuck-approve recovery (ADR 0004): a function that died mid-approve leaves `approving` behind.
  if (p.status === "approving") {
    if (Date.now() - (p.approvingAt ?? p.createdAt) < APPROVING_STUCK_MS) return json(409, { error: "already_handled" });
    const claimed = await updateProposal({ ...p, approvingAt: Date.now() }, current);   // one recovery at a time
    if (claimed === null) return json(409, { error: "already_handled" });
    let hit: { sha: string; url: string } | null;
    try { hit = await findProposalCommit(p.id, p.baseCommitSha); } catch (e) {
      console.error("approve recovery failed", e instanceof Error ? e.message : "unknown");
      return json(502, { error: "commit_failed" });            // still `approving`; retryable again after 2 min
    }
    if (hit) {
      const done: Proposal = { ...p, status: "committed", commitSha: hit.sha, commitUrl: hit.url };
      if ((await updateProposal(done, claimed)) === null) return json(409, { error: "already_handled" });
      context.waitUntil?.(audit("proposal.committed", { id: p.id, agent: p.agent, by: admin.userId, sha: hit.sha, recovered: true }));
      return json(200, { proposal: publicProposal(done) });
    }
    // The commit never landed: back to pending, then approve normally below (the stale check still runs).
    p = { ...p, status: "pending" };
    const reset = await updateProposal(p, claimed);
    if (reset === null) return json(409, { error: "already_handled" });
    current = reset;
  }
  if (p.status !== "pending") return json(409, { error: "not_pending", proposal: publicProposal(p) });

  if (Date.now() - p.createdAt > PROPOSAL_TTL_MS) {
    await updateProposal({ ...p, status: "expired" }, current);
    return json(410, { error: "expired" });
  }
  // Never trust the stored copy blindly: run the same checks as at proposal time.
  const v = validateProposalInput({ title: p.title, summary: p.summary, files: p.files.map((f) => ({ path: f.path, action: f.action, content: f.content ?? "" })) });
  if (!v.ok) return json(422, { error: "invalid_proposal", detail: v.error });

  p = { ...p, status: "approving", approvingAt: Date.now() };
  const etag = await updateProposal(p, current);
  if (etag === null) return json(409, { error: "already_handled" });

  let result: CommitResult;
  try {
    result = await commitFiles({
      baseCommitSha: p.baseCommitSha,
      message: commitMessage(p),
      files: p.files.map((f) => ({ path: f.path, content: f.action === "delete" ? null : f.content, before: f.before })),
    });
  } catch (e) {
    console.error("approve failed", e instanceof Error ? e.message : "unknown");
    // The ref update is the last step, so main was not moved; allow a retry.
    await updateProposal({ ...p, status: "pending" }, etag).catch(() => undefined);
    return json(502, { error: "commit_failed" });
  }

  // From here main may already have moved: never fall back to "pending" (a retry would try to commit twice).
  const next: Proposal = result.status === "committed"
    ? { ...p, status: "committed", commitSha: result.sha, commitUrl: result.url }
    : { ...p, status: "stale", staleFiles: result.changed };
  const saved = await updateProposal(next, etag).catch(() => null);
  if (saved === null) console.error("approve: status write failed after GitHub step", p.id, next.status);
  // Audit: user id (Supabase sub) only, no email.
  context.waitUntil?.(audit(`proposal.${next.status}`, { id: p.id, agent: p.agent, by: admin.userId, sha: next.commitSha ?? null }));
  return json(result.status === "committed" ? 200 : 409, { proposal: publicProposal(next) });
};

export const config: Config = {
  path: "/api/proposals/:id/approve",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
