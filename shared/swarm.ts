// Swarm: a lead chat splits a task into parts, the person approves the split in Activities, and Morphise starts each
// part as a child agent of the lead. When the children finish, their results go back to the lead in one message.
// Approach from docs/2026-12-24-2352_agent-swarm_research.md (option A): one lead, an approved split, results to the lead.
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const SWARM_TOOL = "swarm_propose";
export const SWARM_MAX_PARTS = 5;
export const SWARM_MEMBER = "morphise.swarmLead";

export const partSchema = z.object({
  title: z.string().trim().min(1).max(80),
  goal: z.string().trim().min(1).max(2000),
  files: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
  done: z.string().trim().min(1).max(600),
});
export type SwarmPart = z.infer<typeof partSchema>;
export const proposalInput = z.object({
  summary: z.string().trim().min(1).max(400).describe("One line: what the whole task is"),
  parts: z.array(partSchema).min(2).max(SWARM_MAX_PARTS).describe("Independent parts, each done by its own agent"),
});
export type SwarmProposalInput = z.infer<typeof proposalInput>;

export const memberSchema = z.object({ agentId: z.string(), title: z.string(), result: z.string().nullable() });
export const swarmSchema = z.object({
  version: z.literal(1),
  leadId: z.string(),
  status: z.enum(["proposed", "running", "discarded"]),
  summary: z.string(),
  parts: z.array(partSchema),
  ownWorktrees: z.boolean(),
  members: z.array(memberSchema),
  proposedAt: z.string(),
  startedAt: z.string().nullable(),
  resultsSentAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type Swarm = z.infer<typeof swarmSchema>;

const leadInput = z.object({ leadId: z.string().min(1).max(200) });
export const swarmRead = defineRpc({ name: "swarm.read", input: leadInput, output: swarmSchema.nullable() });
export const swarmStart = defineRpc({ name: "swarm.start", input: leadInput.extend({ ownWorktrees: z.boolean() }), output: swarmSchema });
export const swarmDiscard = defineRpc({ name: "swarm.discard", input: leadInput, output: swarmSchema.nullable() });

/** Files named by more than one part, with the parts that name them. Two agents editing one file is the conflict to warn about. */
export function overlaps(parts: readonly SwarmPart[]): { file: string; parts: string[] }[] {
  const byFile = new Map<string, string[]>();
  for (const part of parts) for (const file of new Set(part.files.map((value) => value.replace(/^\.\//, "")))) byFile.set(file, [...(byFile.get(file) ?? []), part.title]);
  return [...byFile].filter(([, names]) => names.length > 1).map(([file, names]) => ({ file, parts: names }));
}

/** The first message each child gets. */
export function partPrompt(summary: string, part: SwarmPart, index: number, total: number): string {
  return [
    `You are one of ${total} agents working in parallel on: ${summary}`,
    `Your part (${index + 1} of ${total}): ${part.title}`,
    "", part.goal, "",
    part.files.length ? `Work only in these files or folders: ${part.files.join(", ")}. Other agents own the rest; do not edit outside them.` : "Other agents are working on the other parts; keep to yours.",
    `Done when: ${part.done}`,
    "When you finish, end your reply with a short summary of what you changed, what you verified, and anything left.",
  ].join("\n");
}

/** The lead's message once every member has reported. */
export function resultsMessage(summary: string, results: readonly { title: string; text: string }[]): string {
  return [
    `Swarm results for "${summary}" (${results.length} part${results.length === 1 ? "" : "s"}). Combine them into one result, check for conflicts between the parts, and tell me what is left.`,
    ...results.map((result) => `\n## ${result.title}\n${result.text.trim().slice(-4000)}`),
  ].join("\n");
}

/** A git branch name for a part: swarm/<lead>/<n>-<title>. */
export function partBranch(leadId: string, index: number, title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "part";
  return `swarm/${leadId.slice(0, 8)}/${index + 1}-${slug}`;
}
