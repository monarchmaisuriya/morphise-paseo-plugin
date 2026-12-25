// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): index.client.tsx
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { NewWorkspaceScreen } from "./host";
import { closeNewWorkspace, openNewWorkspace, setDialogAdded } from "./store";
import { installTakeover, restoreBuiltinShortcut } from "./takeover";
import { installDialogStyle } from "./web";

// Paseo reads its stored shortcuts when it starts, before the plugin's settings load, so the last choice is remembered here.
const CACHE_KEY = "@morphise-islands:dialog";
const storage = () => (globalThis as { localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void } }).localStorage;

/**
 * Everything the New workspace dialog adds to Paseo (its actions, shortcuts, Command Center items and the takeover of Paseo's
 * own New workspace) exists only while the setting is on. It lives outside the sidebar, which can unmount while the app runs.
 */
export function createDialogSwitch(client: PluginClientContext) {
  let removers: (() => unknown)[] = [];
  const remove = () => {
    setDialogAdded(false);
    for (const undo of removers.reverse()) void undo();
    removers = [];
  };
  const set = (on: boolean) => {
    try { storage()?.setItem(CACHE_KEY, on ? "on" : "off"); } catch { /* Storage is off: the setting still applies once it loads. */ }
    if (on === removers.length > 0) return;
    if (!on) {
      closeNewWorkspace();
      remove();
      restoreBuiltinShortcut();
      return;
    }
    removers = [
      client.addScreen({ id: "new", title: "New workspace", Component: NewWorkspaceScreen }),
      client.addAction({ id: "workspace.new", title: "New workspace (dialog)", icon: "SquarePlus", context: "global", run: () => openNewWorkspace() }),
      client.addKeybinding({ action: "workspace.new", combo: "Mod+N" }),
      // Scoped to the dialog, so it outranks Paseo's own Mod+P only while the dialog is open.
      client.addAction({ id: "workspace.pick-project", title: "Pick project in the New workspace dialog", icon: "FolderOpen", context: "global" }),
      client.addKeybinding({ action: "workspace.pick-project", combo: "Mod+P", when: { scope: "new-workspace" } }),
      client.addCommandCenterItem({ id: "new-workspace-dialog", action: "workspace.new", keywords: ["create", "worktree", "floating"] }),
      client.addCommandCenterItem({
        id: "new-workspace-here",
        title: "New workspace in this project",
        icon: "SquarePlus",
        context: "workspace",
        keywords: ["create", "worktree", "floating"],
        onSelect: ({ workspace }) => openNewWorkspace(workspace.projectId),
      }),
      installTakeover(),
      installDialogStyle(),
    ];
    setDialogAdded(true);
  };
  try { if (storage()?.getItem(CACHE_KEY) === "on") set(true); } catch { /* As above. */ }
  return {
    set,
    /** Morphise stops (an update, or it is turned off): Paseo's own shortcut comes back. The choice stays remembered. */
    stop() {
      if (!removers.length) return;
      closeNewWorkspace();
      remove();
      restoreBuiltinShortcut();
    },
  };
}
export type DialogSwitch = ReturnType<typeof createDialogSwitch>;
