// POST /api/proposals/:id/reject — mark a pending proposal rejected. Nothing is written to GitHub.
import type { Config, Context } from "@netlify/functions";
import { requireAdmin } from "../lib/auth.ts";
import { errors, json, originAllowed } from "../lib/http.ts";
import { audit, getProposal, publicProposal, updateProposal } from "../lib/proposals.ts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return errors.methodNotAllowed();
  if (!originAllowed(req)) return errors.forbidden("bad_origin");
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const found = await getProposal(context.params?.id ?? "");
  if (!found) return errors.notFound();
  if (found.data.status !== "pending") return json(409, { error: "not_pending", proposal: publicProposal(found.data) });
  const next = { ...found.data, status: "rejected" as const };
  if ((await updateProposal(next, found.etag)) === null) return json(409, { error: "already_handled" });
  context.waitUntil?.(audit("proposal.rejected", { id: next.id, by: admin.userId }));
  return json(200, { proposal: publicProposal(next) });
};

export const config: Config = { path: "/api/proposals/:id/reject", method: "POST" };
