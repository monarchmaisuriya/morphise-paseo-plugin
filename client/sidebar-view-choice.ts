import { useCallback, useSyncExternalStore } from "react";
import type { PluginSidebarViewController } from "@getpaseo/plugin/client";
import { createValueStore } from "./profile-store";

// Morphise's sidebar view, as registered in sections.tsx.
export const SIDEBAR_VIEW_ID = "profile-view";

// Paseo's control over which sidebar view this app shows; null on hosts older than 0.21, which have none.
export const sidebarViewControl = createValueStore<PluginSidebarViewController | null>(null);

export function sidebarViewOf(client: { sidebarView?: Partial<PluginSidebarViewController> }): PluginSidebarViewController | null {
  return typeof client.sidebarView?.select === "function" ? (client.sidebarView as PluginSidebarViewController) : null;
}

/** Shows Morphise's sidebar view when `on`, Paseo's own otherwise. */
export const showMorphiseSidebar = (control: PluginSidebarViewController, on: boolean) => (on ? control.select(SIDEBAR_VIEW_ID) : control.selectDefault());

/** The Command Center item that switches between Morphise's sidebar view and Paseo's own. */
export const sidebarToggleItem = (control: PluginSidebarViewController) => ({ id: "morphise-sidebar-toggle", title: "Toggle Morphise sidebar", icon: "PanelLeft", keywords: ["sidebar", "view", "morphise", "paseo", "switch"], context: "global" as const, onSelect: () => control.toggle(SIDEBAR_VIEW_ID) });

/** Whether Morphise's sidebar view is the one this app shows; false without the control. */
export function useMorphiseSidebarActive(control: PluginSidebarViewController | null): boolean {
  const subscribe = useCallback((listener: () => void) => (control ? control.subscribe(listener) : () => {}), [control]);
  return useSyncExternalStore(subscribe, () => control?.isActive(SIDEBAR_VIEW_ID) ?? false);
}
