// POST /api/proposals/:id/approve — re-validate, then ONE atomic commit on main (D3), fast-forward only.
// Single use: the status moves pending -> approving with an ETag compare-and-set before any GitHub write.
// Step-up: Approve deploys to production, so it needs a sign-in within 15 minutes (401 reauth_required).
// Netlify rate-limit rule 2 of 2 (Free plan, D4): 10 requests per 60 s per IP.
import type { Config, Context } from "@netlify/functions";
import { requireRecentAdmin } from "../lib/auth.ts";
import { errors, json, originAllowed } from "../lib/http.ts";
import { APPROVING_STUCK_MS, audit, commitMessage, getProposal, PROPOSAL_TTL_MS, publicProposal, updateProposal, validateProposalInput, type Proposal } from "../lib/proposals.ts";
import { commitFiles, findProposalCommit, RefUpdateUnknownError, type CommitResult, type RecoveryLookup } from "../lib/github.ts";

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
    // `approving` never goes back to `pending` unless the walk reached baseCommitSha without finding a commit
    // that carries this proposal's closing block AND its content (B1). The UI relies on that.
    let hit: RecoveryLookup;
    try { hit = await findProposalCommit(p.id, p.baseCommitSha, expectedFiles(p)); } catch (e) {
      console.error("approve recovery failed", e instanceof Error ? e.message : "unknown");
      // Still `approving` and the earlier commit may have landed: that is "unknown", never "commit_failed"
      // (which promises main did not move). Retryable again after 2 min.
      return json(502, { error: "commit_unknown" });
    }
    if (hit.status === "found") {
      const done: Proposal = { ...p, status: "committed", commitSha: hit.sha, commitUrl: hit.url };
      if ((await updateProposal(done, claimed)) === null) return json(409, { error: "already_handled" });
      context.waitUntil?.(audit("proposal.committed", { id: p.id, agent: p.agent, by: admin.userId, sha: hit.sha, recovered: true }));
      return json(200, { proposal: publicProposal(done) });
    }
    if (hit.status === "inconclusive") {
      // Too many commits since the base (or history we can't follow): absence is unproven, so never `pending`.
      // `stale` is terminal and safe: nothing is written, and the agent can propose again on the current main.
      console.error("approve recovery: inconclusive walk, marking stale", { id: p.id });
      const stale: Proposal = { ...p, status: "stale", staleFiles: [] };
      if ((await updateProposal(stale, claimed)) === null) return json(409, { error: "already_handled" });
      context.waitUntil?.(audit("proposal.stale", { id: p.id, agent: p.agent, by: admin.userId, sha: null, recovered: true }));
      return json(409, { proposal: publicProposal(stale) });
    }
    // Proven absent: back to pending, then approve normally below (the stale check still runs).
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
    if (e instanceof RefUpdateUnknownError) {
      // The ref update was sent and its outcome is unknown: main may already point at our commit (M1).
      // Stay `approving`; stuck-approve recovery settles it after APPROVING_STUCK_MS.
      console.error("approve: ref update outcome unknown", { id: p.id, status: e.status });
      context.waitUntil?.(audit("proposal.commit_unknown", { id: p.id, agent: p.agent, by: admin.userId, sha: null }));
      return json(502, { error: "commit_unknown" });
    }
    console.error("approve failed", e instanceof Error ? e.message : "unknown");
    // Any other error came before the ref update was sent (those steps only create unreferenced git objects)
    // or after GitHub definitely refused it (409/422), so main did not move to our commit: allow a retry.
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

/** What each proposed file must contain once the commit has landed (null = deleted). */
function expectedFiles(p: Proposal) {
  return p.files.map((f) => ({ path: f.path, content: f.action === "delete" ? null : f.content }));
}

export const config: Config = {
  path: "/api/proposals/:id/approve",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
