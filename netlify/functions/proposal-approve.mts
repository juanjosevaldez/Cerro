// POST /api/proposals/:id/approve — re-validate, then ONE atomic commit on main (D3), fast-forward only.
// Single use: the status moves pending -> approving with an ETag compare-and-set before any GitHub write.
// Netlify rate-limit rule 2 of 2 (Free plan, D4): 10 requests per 60 s per IP.
import type { Config, Context } from "@netlify/functions";
import { requireAdmin } from "../lib/auth.ts";
import { errors, json, originAllowed } from "../lib/http.ts";
import { audit, getProposal, PROPOSAL_TTL_MS, publicProposal, updateProposal, validateProposalInput, type Proposal } from "../lib/proposals.ts";
import { commitFiles } from "../lib/github.ts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return errors.methodNotAllowed();
  if (!originAllowed(req)) return errors.forbidden("bad_origin");
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  if (!process.env.GITHUB_TOKEN) return errors.unavailable("GITHUB_TOKEN is not set");

  const found = await getProposal(context.params?.id ?? "");
  if (!found) return errors.notFound();
  let p: Proposal = found.data;
  if (p.status !== "pending") return json(409, { error: "not_pending", proposal: publicProposal(p) });

  if (Date.now() - p.createdAt > PROPOSAL_TTL_MS) {
    await updateProposal({ ...p, status: "expired" }, found.etag);
    return json(410, { error: "expired" });
  }
  // Never trust the stored copy blindly: run the same checks as at proposal time.
  const v = validateProposalInput({ title: p.title, summary: p.summary, files: p.files.map((f) => ({ path: f.path, action: f.action, content: f.content ?? "" })) });
  if (!v.ok) return json(422, { error: "invalid_proposal", detail: v.error });

  const etag = await updateProposal({ ...p, status: "approving" }, found.etag);
  if (etag === null) return json(409, { error: "already_handled" });
  p = { ...p, status: "approving" };

  try {
    const result = await commitFiles({
      baseCommitSha: p.baseCommitSha,
      // No email or user id in the message: commits are public. Who approved is in the audit log (Blobs).
      message: `agent(${p.agent}): ${p.title}\n\n${p.summary}\n\nProposal: ${p.id}\nApproved via Agent Console`,
      files: p.files.map((f) => ({ path: f.path, content: f.action === "delete" ? null : f.content })),
    });
    const next: Proposal = result.status === "committed"
      ? { ...p, status: "committed", commitSha: result.sha, commitUrl: result.url }
      : { ...p, status: "stale", staleFiles: result.changed };
    await updateProposal(next, etag);
    context.waitUntil?.(audit(`proposal.${next.status}`, { id: p.id, agent: p.agent, by: admin.userId, sha: next.commitSha ?? null }));
    return json(result.status === "committed" ? 200 : 409, { proposal: publicProposal(next) });
  } catch (e) {
    console.error("approve failed", e instanceof Error ? e.message : "unknown");
    await updateProposal({ ...p, status: "pending" }, etag);   // nothing was written; allow a retry
    return json(502, { error: "commit_failed" });
  }
};

export const config: Config = {
  path: "/api/proposals/:id/approve",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
