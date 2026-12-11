import type { PluginClientContext } from "@getpaseo/plugin/client";
import { openSettingsPage, provideSettingsPage } from "../settings-navigation";
import { CleanupSettings } from "./settings";
import { NewWorkspaceDefaults } from "../new-workspace-defaults";
import { NewWorkspaceDefaultsSettings } from "../new-workspace-defaults-settings";
import { IndependentProjectsSettings } from "../independent-projects-settings";

export function registerBranches(client: PluginClientContext) {
  const removers = [client.addNewWorkspaceItem({ id: "new-workspace-defaults", Component: NewWorkspaceDefaults })];
  removers.push(provideSettingsPage("new-workspace-defaults", NewWorkspaceDefaultsSettings));
  removers.push(provideSettingsPage("independent-projects", IndependentProjectsSettings));
  removers.push(provideSettingsPage("branch-cleanup", CleanupSettings));
  removers.push(client.addCommandCenterItem({ id: "open-branch-cleanup", title: "Branch cleanup", icon: "GitBranch", context: "global", keywords: ["branch", "git", "cleanup"], onSelect: () => openSettingsPage(client, "branch-cleanup") }));
  return () => removers.forEach((remove) => remove());
}
