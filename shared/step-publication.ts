import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const STEPS_UPDATE_TOOL = "morphise_steps_update";
export const STEPS_PUBLICATION_KIND = "steps-card";
export const publishedStep = z.object({ text: z.string().trim().min(1).max(1000), status: z.enum(["pending", "in_progress", "completed", "cancelled"]) }).strict();
export const stepsUpdateInput = z.object({ action: z.enum(["read", "update"]), request_id: z.string().min(1).max(200).optional(), steps: z.array(publishedStep).max(100).optional() }).strict().refine(input => input.action === "read" ? input.steps === undefined && input.request_id === undefined : input.steps !== undefined && input.request_id !== undefined, "Read takes no list; update requires request_id and the full steps list.");
export const stepsPublication = z.object({ steps: z.array(publishedStep).max(100),
  source: z.object({ requestId: z.string().min(1).max(200), requestAt: z.string().nullable(), request: z.string().max(1200), turnId: z.string().min(1).max(200) }).strict(),
}).strict();

export function readPublishedSteps(item: unknown): z.output<typeof stepsPublication> | null {
  if (typeof item !== "object" || item === null) return null;
  const row = item as Record<string, unknown>;
  if (row.type !== "plugin" || row.pluginId !== "morphise" || row.kind !== STEPS_PUBLICATION_KIND || row.version !== 1) return null;
  const parsed = stepsPublication.safeParse(row.data);
  return parsed.success ? parsed.data : null;
}

export const stepsSupport = z.object({ status: z.enum(["available", "unavailable", "unknown"]), reason: z.string() });
export type StepsSupport = z.output<typeof stepsSupport>;
export const readStepsSupport = defineRpc({ name: "steps.support", input: z.object({ agentId: z.string().min(1).max(200) }), output: stepsSupport });
