import { registerTeamParts } from "../../shared/team/register";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import {
  getCachedSwarmSettings,
  loadSwarmSettingsAtStartup,
  startSwarmChromeController,
  SWARM_PANEL_ID,
  SwarmWorkspaceRowBadge,
} from "./chrome";
import { createSwarmPanel } from "./components/SwarmPanel";
import { SettingsScreen } from "./SettingsScreen";
import { messages } from "./i18n";
import { addSwarmCommand } from "./start";
import { GoalWorkPanel } from "./GoalWork";
import { startGoal } from "../../shared/team/goal";

export default function contribute(client: PluginClientContext) {
  return registerTeamParts((track) => {
    track(loadSwarmSettingsAtStartup(client));
    track(startSwarmChromeController(client));
    track(addSwarmCommand(client));
    track(client.addAgentPanel({ id: "goal-work", title: "Goal Work", icon: "ListChecks", locations: ["explorer", "workspace"], Component: GoalWorkPanel }));
    track(client.addSlashCommand({ name: "morphise-goal", context: "agent", description: "Run an autonomous goal with explicit acceptance and safe recovery. Existing swarms are unchanged.", argumentHint: "goal | acceptance criteria", async onSubmit({ args, agent, workspaceLayout }) {
      const split = args.indexOf("|");
      if (split < 1 || !args.slice(split + 1).trim()) throw new Error("Use /morphise-goal goal | explicit acceptance criteria. Existing user permissions remain in force.");
      await client.rpc(startGoal, { agentId: agent.id, goal: args.slice(0, split).trim(), criteria: args.slice(split + 1).trim() });
      workspaceLayout.open({ panelId: "morphise/goal-work", params: { agentId: agent.id } });
    } }));
    track(client.addAgentPanel({
      id: SWARM_PANEL_ID,
      title: messages.message("swarm"),
      icon: "Network",
      locations: ["explorer", "workspace"],
      Component: createSwarmPanel(client),
    }));
    track(client.addCommandCenterItem({
      id: "open-swarm-board",
      context: "agent",
      title: messages.message("openBoard"),
      icon: "Network",
      keywords: ["swarm", "board", "workers", "蜂群", "看板"],
      onSelect(ctx) {
        ctx.openPanel(SWARM_PANEL_ID, { location: getCachedSwarmSettings().defaultPanelLocation });
      },
    }));
    track(client.addWorkspaceRowBadgeItem({
      id: "swarm-status",
      title: messages.message("activeSwarm"),
      icon: "Network",
      Component: SwarmWorkspaceRowBadge,
    }));
    track(client.addSettingsScreen({ id: "morphise-swarm-settings", title: messages.message("swarm"), icon: "Network", Component: SettingsScreen }));
  });
}
