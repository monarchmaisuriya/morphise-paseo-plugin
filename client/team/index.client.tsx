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

export default function contribute(client: PluginClientContext) {
  return registerTeamParts((track) => {
    track(loadSwarmSettingsAtStartup(client));
    track(startSwarmChromeController(client));
    track(addSwarmCommand(client));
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
