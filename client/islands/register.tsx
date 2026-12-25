// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): index.client.tsx
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { provideSettingsPage } from "../settings-navigation";
import { createDialogSwitch } from "./dialog";
import { createIslandsHost } from "./host";
import { IslandSettings } from "./settings";
import { bindClient } from "./store";
import { createThemeSwitch } from "./themes";
import { removeIslands, restoreIslandsFromCache } from "./web";

export function registerIslands(client: PluginClientContext) {
  bindClient(client);
  const themes = createThemeSwitch(client);
  themes.set(restoreIslandsFromCache());
  const dialog = createDialogSwitch(client);
  const removers = [
    provideSettingsPage("islands", IslandSettings),
    // Nothing to see: it follows the settings and the theme, and holds the dialog.
    client.addSidebarFooterItem({ id: "islands-host", title: "Islands", Component: createIslandsHost(themes, dialog) }),
  ];
  return () => {
    for (const remove of removers.reverse()) void remove();
    dialog.stop();
    themes.set(false);
    removeIslands();
    bindClient(null);
  };
}
