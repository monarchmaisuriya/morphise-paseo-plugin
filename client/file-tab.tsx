import { useWorkspaceLayout, type PluginClientContext, type PluginWorkspaceLayout, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { createFile, FILE_TAB_PANEL, lookUpPath } from "../shared/file-tab";
import { Button, Field, IconButton, useTokens } from "./ui/kit";
import { desktopApp } from "./web";

// The File item in a workspace's + menu (shared/file-tab.ts): type the path of any file on the computer and press Enter, or pick one with
// the system's file browser (desktop app). An existing file opens in Paseo's own file tab; a typed path that does not exist is created
// empty first. This tab then closes itself so the file takes its place.

type Rpc = PluginClientContext["rpc"];
let rpc: Rpc | null = null;

type Dialog = { open?(options: object): Promise<unknown> };
/** The desktop app's file picker (the same bridge as Paseo's Browse); null when this client has none or nothing was picked. */
async function pickFile(defaultPath: string | undefined): Promise<string | null> {
  const dialog = (globalThis as { paseoDesktop?: { dialog?: Dialog } }).paseoDesktop?.dialog;
  if (typeof dialog?.open !== "function") return null;
  const picked = await dialog.open({ directory: false, multiple: false, ...(defaultPath ? { defaultPath } : {}) });
  return typeof picked === "string" ? picked : null;
}

export function FileTabPanel({ workspaceId, theme, layout, tab }: PluginWorkspacePanelProps) {
  const t = useTokens(theme, layout.compact);
  const workspaceLayout = useWorkspaceLayout(workspaceId);
  const [path, setPath] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const typed = path.trim();
  const browse = desktopApp();

  // Paseo's file tab takes the place of this one.
  const openFile = (absolute: string) => {
    workspaceLayout.open({ panelId: "paseo/file", params: { path: absolute } }, { intent: "reveal" });
    workspaceLayout.close(tab.id);
  };
  const fail = (error: unknown, what: string) => { if (alive.current) setMessage(`Could not open ${what}: ${error instanceof Error ? error.message : String(error)}`); };

  // `create` is false for a picked path: the picker only returns files that exist, so a missing one means the daemon is on another computer.
  const open = async (target: string, create: boolean) => {
    if (!rpc) return setMessage("Morphise is not connected to this host.");
    setBusy(true); setMessage(null);
    try {
      const found = await rpc(lookUpPath, { workspaceId, path: target });
      if (!alive.current) return;
      if (!found.ok) return setMessage(found.reason);
      if (found.kind === "folder") return setMessage(`${found.path} is a folder. Add a file name after it.`);
      if (found.kind === "file") return openFile(found.path);
      if (!create) return setMessage(`${found.path} is not on the computer this workspace runs on.`);
      const made = await rpc(createFile, { workspaceId, path: target });
      if (!alive.current) return;
      if (made.ok) openFile(made.path);
      else setMessage(made.reason);
    } catch (error) { fail(error, target); }
    finally { if (alive.current) setBusy(false); }
  };
  const submit = () => { if (typed && !busy) void open(typed, true); };
  const pick = async () => {
    if (busy) return;
    setMessage(null);
    try {
      // The picker starts in the workspace's folder.
      const base = rpc ? await rpc(lookUpPath, { workspaceId, path: "." }).catch(() => null) : null;
      const picked = await pickFile(base?.ok ? base.path : undefined);
      if (!alive.current || !picked) return;
      setPath(picked);
      await open(picked, false);
    } catch (error) { fail(error, "the file browser"); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0, paddingHorizontal: t.inset, paddingTop: t.compact ? t.inset : 48 }}>
      <View style={{ width: "100%", maxWidth: 680, alignSelf: "center", gap: t.space.sm }}>
        <Text accessibilityRole="header" style={[t.text.title, { fontSize: 18 }]}>Open a file</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
          <Field t={t} grow plain value={path} onChangeText={(next) => { setPath(next); setMessage(null); }} onSubmit={submit} autoFocus icon="FileText" accessibilityLabel="File path" placeholder="~/notes.md, /etc/hosts or src/app.ts" />
          {browse ? <IconButton t={t} outlined icon="FolderOpen" label="Browse for a file" disabled={busy} onPress={() => void pick()} /> : null}
          <Button t={t} label={busy ? "Opening…" : "Open"} variant="primary" disabled={!typed || busy} onPress={submit} />
        </View>
        {message ? <Text accessibilityRole="alert" style={t.text.danger}>{message}</Text> : <Text style={t.text.meta}>Any file on this computer. A path that doesn't exist yet is created.</Text>}
      </View>
    </View>
  );
}

type Layout = Pick<PluginWorkspaceLayout, "open">;
const openInEditor = (layout: Layout, path: string) => { layout.open({ panelId: "paseo/file", params: { path } }, { intent: "reveal" }); };

/** The next free name for a new file in `folder`: untitled.md, then untitled-2.md and so on. */
export async function freeUntitled(look: (path: string) => Promise<"file" | "folder" | "missing" | null>, folder: string): Promise<string> {
  for (let index = 1; index < 1000; index++) {
    const path = `${folder.replace(/\/+$/, "")}/${index === 1 ? "untitled" : `untitled-${index}`}.md`;
    if ((await look(path)) === "missing") return path;
  }
  throw new Error("Every untitled name up to untitled-999.md is taken in this workspace");
}

/** Cmd+Shift+O: the system file browser, then the picked file in Paseo's editor. Elsewhere than the desktop app, the File tab. */
export async function browseAndOpen(workspaceId: string, layout: Layout) {
  if (!desktopApp()) { layout.open({ panelId: FILE_TAB_PANEL }, { intent: "reveal" }); return; }
  const base = rpc ? await rpc(lookUpPath, { workspaceId, path: "." }).catch(() => null) : null;
  const picked = await pickFile(base?.ok ? base.path : undefined);
  if (picked) openInEditor(layout, picked);
}

/** Option+Cmd+N: a new empty file (untitled.md, or the next free number) in the workspace's folder, open in Paseo's editor. */
export async function newFileInEditor(workspaceId: string, layout: Layout) {
  if (!rpc) throw new Error("Morphise is not connected to this host");
  const call = rpc;
  const base = await call(lookUpPath, { workspaceId, path: "." });
  if (!base.ok) throw new Error(base.reason);
  const path = await freeUntitled(async (candidate) => { const found = await call(lookUpPath, { workspaceId, path: candidate }); return found.ok ? found.kind : null; }, base.path);
  const made = await call(createFile, { workspaceId, path });
  if (!made.ok) throw new Error(made.reason);
  openInEditor(layout, made.path);
}

export const BROWSE_ACTION = "file.browse-and-open";
export const NEW_FILE_ACTION = "file.new";

/** The File item in each workspace's + menu, a Command Center item that opens it, and the two file shortcuts (rebindable in Settings). */
export function registerFileTab(client: PluginClientContext) {
  rpc = client.rpc.bind(client) as Rpc;
  const removers = [
    client.addWorkspacePanel({ id: FILE_TAB_PANEL, title: "File", icon: "FilePlus", Component: FileTabPanel }),
    client.addCommandCenterItem({ id: "file-open-or-create", title: "Open or create a file", icon: "FilePlus", context: "workspace", keywords: ["file", "new file", "create", "open", "edit", "editor", "path", "browse"], onSelect: ({ workspaceLayout }) => { workspaceLayout.open({ panelId: FILE_TAB_PANEL }, { intent: "reveal" }); } }),
    client.addAction({ id: BROWSE_ACTION, title: "Open a file from the file browser", icon: "FolderOpen", context: "workspace", run: ({ workspace, workspaceLayout }) => browseAndOpen(workspace.id, workspaceLayout) }),
    client.addKeybinding({ action: BROWSE_ACTION, combo: "Mod+Shift+O" }),
    client.addCommandCenterItem({ id: "file-browse-and-open", action: BROWSE_ACTION, keywords: ["file", "open", "browse", "finder", "picker", "editor"] }),
    client.addAction({ id: NEW_FILE_ACTION, title: "New file", icon: "FilePlus", context: "workspace", run: ({ workspace, workspaceLayout }) => newFileInEditor(workspace.id, workspaceLayout) }),
    client.addKeybinding({ action: NEW_FILE_ACTION, combo: "Mod+Alt+N" }),
    client.addCommandCenterItem({ id: "file-new", action: NEW_FILE_ACTION, keywords: ["file", "new", "untitled", "create", "editor"] }),
  ];
  return () => { [...removers].reverse().forEach((remove) => remove()); rpc = null; };
}
