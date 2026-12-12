import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useSyncExternalStore } from "react";
import { openSearch, sidebarRailApplied, subscribeSidebarRail } from "./polish/web/sidebar-rail";

// Search as a row of the app rail. While the rail shows, Paseo's own Search and New workspace leave the sidebar's top row; this
// row brings Search back in the rail, and Settings > Sidebar > Header orders it or turns it off like any other header item.
// Without the rail it draws nothing, so Paseo's top-row Search is the only one.
function RailSearch(_: PluginSidebarItemProps) {
  const shown = useSyncExternalStore(subscribeSidebarRail, sidebarRailApplied, () => false);
  if (!shown) return null;
  return <SidebarRow icon="Search" label="Search" onPress={() => void openSearch()} />;
}

export function registerRailSearch(client: PluginClientContext) {
  return client.addSidebarHeaderItem({ id: "search", title: "Search", Component: RailSearch });
}
