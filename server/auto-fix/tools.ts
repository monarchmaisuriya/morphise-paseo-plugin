// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { defineAgentTool } from "@getpaseo/plugin/server";
import { z } from "zod";
import { CONSENT_METADATA_KEY, PrUrlSchema, type WatchState } from "../../shared/auto-fix/types";
import type { Watcher } from "./watcher";

const describe = (state: WatchState | null) => ({ text: state ? `Auto-fix ${state.enabled ? "on" : "off"}: ${state.status}. ${state.statusDetail}${state.lastError ? ` Last error: ${state.lastError}` : ""}` : "Auto-fix has not been enabled for this agent.", structuredContent: state });
export function createAgentTools(watcher: Watcher) {
  return [
    defineAgentTool({
      name: "autofix_status", title: "Auto-fix status", description: "Read Auto-fix status for this agent only.", input: z.object({}).strict(),
      async execute(_input, { agent, paseo }) { await watcher.use(paseo); return describe(await watcher.status(agent.id)); },
    }),
    defineAgentTool({
      name: "autofix_enable", title: "Enable Auto-fix", description: "Resume Auto-fix on this agent only, after the user has enabled Auto-fix for it. Cannot grant initial consent.", input: z.object({ prUrl: PrUrlSchema.optional() }).strict(),
      async execute({ prUrl }, { agent, paseo }) {
        const ref = paseo.agents.ref(agent.id); await ref.refresh();
        if (ref.metadata?.[CONSENT_METADATA_KEY] !== true) throw new Error("Enable Auto-fix using the panel or /autofix before using this tool");
        await watcher.use(paseo);
        const current = await watcher.status(agent.id);
        if (current?.enabled) {
          if (prUrl && prUrl !== current.pr?.url) throw new Error("Change the watched pull request using /autofix with its URL");
          return describe(current);
        }
        return describe(await watcher.enable(agent.id, prUrl));
      },
    }),
    defineAgentTool({
      name: "autofix_disable", title: "Disable Auto-fix", description: "Stop Auto-fix for this agent only; re-enabling requires user consent again.", input: z.object({}).strict(),
      async execute(_input, { agent, paseo }) { await watcher.use(paseo, { restore: false }); return describe(await watcher.disable(agent.id)); },
    }),
  ];
}
