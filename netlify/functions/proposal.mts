// GET /api/proposals/:id — a proposal with before/after file contents for the diff view.
import type { Config, Context } from "@netlify/functions";
import { requireAdmin } from "../lib/auth.ts";
import { errors, json } from "../lib/http.ts";
import { getProposal, publicProposal } from "../lib/proposals.ts";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") return errors.methodNotAllowed();
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const found = await getProposal(context.params?.id ?? "");
  if (!found) return errors.notFound();
  return json(200, { proposal: publicProposal(found.data) });
};

export const config: Config = { path: "/api/proposals/:id", method: "GET" };
