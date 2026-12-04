import type { PluginClientContext, PluginSurfaceProps } from "@getpaseo/plugin/client";
import type { ComponentType } from "react";
import { SETTINGS_TABS, tabOfPage } from "../shared/settings-directory";
import { createValueStore } from "./profile-store";

// Morphise's settings pages, by page id. Feature modules provide their page here; the tabs in `settings-pages.tsx` draw them.
export const settingsPages = createValueStore<ReadonlyMap<string, ComponentType<PluginSurfaceProps>>>(new Map());
// The page each tab shows, by tab id. A tab not listed shows its first page.
export const selectedPages = createValueStore<ReadonlyMap<string, string>>(new Map());

export function provideSettingsPage(pageId: string, Component: ComponentType<PluginSurfaceProps>) {
  if (!tabOfPage(pageId)) throw new Error(`Settings page ${pageId} belongs to no settings tab`);
  settingsPages.set(new Map(settingsPages.get()).set(pageId, Component));
  return () => {
    if (settingsPages.get().get(pageId) !== Component) return;
    const next = new Map(settingsPages.get());
    next.delete(pageId);
    settingsPages.set(next);
  };
}

export function selectSettingsPage(pageId: string) {
  const tab = tabOfPage(pageId);
  if (!tab) throw new Error(`Unknown settings page: ${pageId}`);
  selectedPages.set(new Map(selectedPages.get()).set(tab.id, pageId));
  return tab.id;
}

/** Opens Morphise settings on one page: its tab, switched to that page. */
export function openSettingsPage(client: Pick<PluginClientContext, "openSettings">, pageId: string) {
  client.openSettings(selectSettingsPage(pageId));
}

export const SETTINGS_TAB_IDS: readonly string[] = SETTINGS_TABS.map((tab) => tab.id);
