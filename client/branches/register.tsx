import type { PluginClientContext } from "@getpaseo/plugin/client";
import { withSettingsDirectory } from "../settings-directory";
import { DefaultBase } from "./default-base";
import { BasesSettings, CleanupSettings } from "./settings";

export function registerBranches(client: PluginClientContext) {
  const removers = [client.addNewWorkspaceItem({ id: "remembered-base", Component: DefaultBase })];
  for (const page of [{ id: "branch-bases", title: "Remembered bases", Component: BasesSettings }, { id: "branch-cleanup", title: "Branch cleanup", Component: CleanupSettings }]) {
    removers.push(client.addSettingsScreen({ ...page, icon: "GitBranch", Component: withSettingsDirectory(page.Component, page.id, (id) => client.openSettings(id)) }));
    removers.push(client.addCommandCenterItem({ id: `open-${page.id}`, title: page.title, icon: "GitBranch", context: "global", keywords: ["branch", "git", "base", "cleanup"], onSelect: () => client.openSettings(page.id) }));
  }
  return () => removers.forEach((remove) => remove());
}
