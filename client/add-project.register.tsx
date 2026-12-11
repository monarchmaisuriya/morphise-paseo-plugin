import { useEffect, useSyncExternalStore } from "react";
import { usePaseo, useSettings, type PluginClientContext, type PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { addProjectSettings } from "../shared/add-project";
import { AddProjectDialog } from "./add-project-dialog";
import { installAddProjectTakeover } from "./add-project-takeover";
import { AddProjectSettings } from "./add-project-settings";
import { provideSettingsPage } from "./settings-navigation";

// Whether Morphise's Add project dialog is open. One store for the whole app, so only one dialog shows even if the host mounts
// the sidebar footer item more than once.
let open = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => { if (open !== value) { open = value; listeners.forEach((listener) => listener()); } };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

// A footer item with nothing to show: it holds the dialog, and while the switch is on it takes Paseo's Add project button and
// shortcut (client/add-project-takeover.ts). The sidebar is always mounted on desktop and web, so the dialog is always reachable.
function AddProjectHost({ theme, layout }: PluginSidebarItemProps) {
  const settings = useSettings(addProjectSettings);
  const on = settings.status === "ready" && settings.values.replaceDialog && layout.platform === "web";
  const shown = useSyncExternalStore(subscribe, () => open, () => open);
  const paseo = usePaseo();
  useEffect(() => (on ? installAddProjectTakeover(() => set(true)) : undefined), [on]);
  useEffect(() => { if (!on) set(false); }, [on]);
  if (!shown) return null;
  return <AddProjectDialog theme={theme} compact={layout.compact} onClose={() => set(false)} openProject={(ref) => paseo.projects.ref(ref).open()} />;
}

export function registerAddProject(client: PluginClientContext) {
  const removers = [
    provideSettingsPage("add-project", AddProjectSettings),
    client.addSidebarFooterItem({ id: "add-project-dialog", title: "Add project dialog", Component: AddProjectHost }),
  ];
  return () => removers.forEach((remove) => remove());
}
