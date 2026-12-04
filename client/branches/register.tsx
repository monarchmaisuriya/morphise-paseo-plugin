import type { PluginClientContext } from "@getpaseo/plugin/client";
import { openSettingsPage, provideSettingsPage } from "../settings-navigation";
import { CleanupSettings } from "./settings";
import { CheckoutPreferences } from "../checkout-preferences";

export function registerBranches(client: PluginClientContext) {
  const removers = [client.addNewWorkspaceItem({ id: "checkout-preferences", Component: CheckoutPreferences })];
  removers.push(provideSettingsPage("branch-cleanup", CleanupSettings));
  removers.push(client.addCommandCenterItem({ id: "open-branch-cleanup", title: "Branch cleanup", icon: "GitBranch", context: "global", keywords: ["branch", "git", "cleanup"], onSelect: () => openSettingsPage(client, "branch-cleanup") }));
  return () => removers.forEach((remove) => remove());
}
