import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const startSwarmRpc = defineRpc({
  name: "team.start",
  input: z.object({ agentId: z.string().trim().min(1), task: z.string().trim().min(1) }),
  output: z.object({ started: z.boolean() }),
});

/** Creates the coordinator's session too, for a new session that has no agent until its first message. */
export const startNewSwarmRpc = defineRpc({
  name: "team.start-new",
  input: z.object({
    workspaceId: z.string().trim().min(1),
    requestId: z.string().trim().min(1).max(200).optional(),
    config: z.object({
      provider: z.string().trim().min(1),
      modeId: z.string().optional(),
      thinkingOptionId: z.string().optional(),
    }),
    metadata: z.object({}),
    task: z.string().trim().min(1),
  }),
  output: z.object({ agentId: z.string().trim().min(1) }),
});

export const stopSwarmRpc = defineRpc({
  name: "team.stop",
  input: z.object({ swarmId: z.string().trim().min(1) }),
  output: z.object({ archived: z.array(z.string()) }),
});
