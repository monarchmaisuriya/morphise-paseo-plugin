import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useSyncExternalStore } from "react";
import { openSchedules, openSearch, sidebarRailApplied, subscribeSidebarRail } from "./polish/web/sidebar-rail";

// Search and Schedules as rows at the top of the app rail. While the rail shows, Paseo's own Search (top row) and Schedules
// (footer) buttons leave view; these rows bring them back in the rail's header, and Settings > Sidebar > Header orders them or
// turns them off like any other header item. Each presses Paseo's own button. Without the rail they draw nothing, so Paseo's
// buttons are the only ones.
function railRow(icon: string, label: string, open: () => boolean) {
  return function RailHeaderButton(_: PluginSidebarItemProps) {
    const shown = useSyncExternalStore(subscribeSidebarRail, sidebarRailApplied, () => false);
    if (!shown) return null;
    return <SidebarRow icon={icon} label={label} onPress={() => void open()} />;
  };
}

export function registerRailHeaderButtons(client: PluginClientContext) {
  const removers = [
    client.addSidebarHeaderItem({ id: "search", title: "Search", Component: railRow("Search", "Search", openSearch) }),
    client.addSidebarHeaderItem({ id: "schedules", title: "Schedules", Component: railRow("CalendarClock", "Schedules", openSchedules) }),
  ];
  return () => { for (const remove of removers) remove(); };
}
