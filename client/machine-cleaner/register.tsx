// Adapted from Machine Cleaner by dutchakdev (MIT, https://github.com/dutchakdev/paseo-plugin-machine-cleaner, v1.2.0
// commit 62f34eded9088a0869cd40b2e1889606605e3329); see NOTICE.md. Morphise registers it as its own screen, a sidebar
// header row, a Command Center item, and a page in Settings > General.
import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { provideSettingsPage } from "../settings-navigation";
import { CleanerScreen } from "./screen";
import { CleanerSettingsScreen } from "./settings";

export const MACHINE_CLEANER_SCREEN = "machine-cleaner";

function CleanerSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return <SidebarRow icon="Eraser" label="Machine cleaner" active={currentScreen?.screenId === MACHINE_CLEANER_SCREEN} onPress={() => openScreen({ screenId: MACHINE_CLEANER_SCREEN })} />;
}

export function registerMachineCleanerClient(client: PluginClientContext) {
  const removers = [
    client.addScreen({ id: MACHINE_CLEANER_SCREEN, title: "Machine cleaner", Component: CleanerScreen }),
    client.addSidebarHeaderItem({ id: MACHINE_CLEANER_SCREEN, title: "Machine cleaner", Component: CleanerSidebarItem }),
    client.addCommandCenterItem({
      id: "open-machine-cleaner",
      title: "Machine cleaner",
      icon: "Eraser",
      keywords: ["cleanup", "disk", "space", "cache", "worktree", "workspace", "plugin", "logs", "large files"],
      context: "global",
      onSelect: ({ openScreen }) => openScreen({ screenId: MACHINE_CLEANER_SCREEN }),
    }),
    provideSettingsPage("machine-cleaner", CleanerSettingsScreen),
  ];
  return () => removers.forEach((remove) => remove());
}
