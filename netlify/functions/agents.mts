// GET /api/agents — the agent list (name, model, personality, skills, knowledge) for signed-in super_admins.
import type { Config, Context } from "@netlify/functions";
import { requireAdmin } from "../lib/auth.ts";
import { errors, json } from "../lib/http.ts";
import { AGENTS } from "../lib/agents-data.ts";

export default async (req: Request, _context: Context) => {
  if (req.method !== "GET") return errors.methodNotAllowed();
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  return json(200, { agents: AGENTS, user: { email: admin.email } });
};

export const config: Config = { path: "/api/agents", method: "GET" };
