import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { McpManagerScreen } from "./screen";

const SCREEN = "mcp-manager";

function McpManagerSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return <SidebarRow icon="Plug" label="MCP servers" active={currentScreen?.screenId === SCREEN} onPress={() => openScreen({ screenId: SCREEN })} />;
}

export function registerMcpManagerClient(client: PluginClientContext) {
  const cleanups = [
    client.addScreen({ id: SCREEN, title: "MCP servers", Component: McpManagerScreen }),
    client.addSidebarHeaderItem({ id: SCREEN, title: "MCP servers", Component: McpManagerSidebarItem }),
    client.addCommandCenterItem({ id: SCREEN, title: "Open MCP servers", icon: "Plug", context: "global", onSelect: ({ openScreen }) => openScreen({ screenId: SCREEN }) }),
  ];
  return () => cleanups.forEach((cleanup) => cleanup());
}
