// Agent list generated at build time by scripts/build-agents.mjs from .claude/agents/*.md.
import agentsJson from "./_generated/agents.json" with { type: "json" };

export type AgentCard = {
  name: string; displayName: string; description: string; model: string; modelLabel: string; personality: string;
  color: string | null; skills: string[]; knowledge: { path: string; title: string }[];
};
export const AGENTS = agentsJson as AgentCard[];
export const findAgent = (name: unknown) => (typeof name === "string" ? AGENTS.find((a) => a.name === name) : undefined);
