import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { View } from "react-native";
import { listRailFooterButtons, RAIL_FOOTER_BUTTONS, sidebarRailApplied, subscribeSidebarRail } from "./polish/web/sidebar-rail";

// Paseo's footer icon line (Add project, Hosts, Schedules, Help, Settings) is fixed: Settings > Sidebar > Footer lists only the
// Usage item and plugin rows. Each of these items puts one of those buttons in that list, so the app rail shows it, hides it
// and orders it with the rest of the footer. The item draws only an empty marker, and only while the rail shows; the rail then
// places Paseo's own button at the marker's place in the order, so its menu, tooltip and shortcut stay Paseo's.
function marker(testID: string) {
  return function RailFooterButton(_: PluginSidebarItemProps) {
    const shown = useSyncExternalStore(subscribeSidebarRail, sidebarRailApplied, () => false);
    return shown ? <View {...({ dataSet: { morphiseRailButton: testID } } as object)} style={{ height: 0 }} /> : null;
  };
}

export function registerRailFooterButtons(client: PluginClientContext) {
  const removers = RAIL_FOOTER_BUTTONS.map(({ id, title, testID }) => client.addSidebarFooterItem({ id, title, Component: marker(testID) }));
  listRailFooterButtons(true);
  return () => {
    listRailFooterButtons(false);
    for (const remove of removers) remove();
  };
}
