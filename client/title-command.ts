// "Generate a title for this chat" in the Command Center: the daemon's title job (shared/agent-titles.ts) writes the
// title itself. It replaced the Agents view's "Preview a title" button when that view was removed.
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { startTitle } from "../shared/agent-titles";

export function registerTitleCommand(client: PluginClientContext) {
  return client.addCommandCenterItem({
    id: "morphise-generate-title",
    title: "Generate a title for this chat",
    icon: "Sparkles",
    keywords: ["title", "rename", "name", "generate"],
    context: "agent",
    onSelect: async ({ agent, rpc }) => {
      await rpc(startTitle, { agentId: agent.id });
    },
  });
}
