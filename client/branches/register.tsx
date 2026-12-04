import type { PluginClientContext } from "@getpaseo/plugin/client";
import { withSettingsDirectory } from "../settings-directory";
import { CleanupSettings } from "./settings";
import { CheckoutPreferences } from "../checkout-preferences";

export function registerBranches(client: PluginClientContext) {
  const removers = [client.addNewWorkspaceItem({ id: "checkout-preferences", Component: CheckoutPreferences })];
  for (const page of [{ id: "branch-cleanup", title: "Branch cleanup", Component: CleanupSettings }]) {
    removers.push(client.addSettingsScreen({ ...page, icon: "GitBranch", Component: withSettingsDirectory(page.Component, page.id, (id) => client.openSettings(id)) }));
    removers.push(client.addCommandCenterItem({ id: `open-${page.id}`, title: page.title, icon: "GitBranch", context: "global", keywords: ["branch", "git", "base", "cleanup"], onSelect: () => client.openSettings(page.id) }));
  }
  return () => removers.forEach((remove) => remove());
}
