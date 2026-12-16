import { useWorkspaceLayout, type PluginClientContext, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { createFile, FILE_TAB_PANEL, lookUpPath } from "../shared/file-tab";
import { Button, Field, useTokens } from "./ui/kit";

// The File item in a workspace's + menu (shared/file-tab.ts): type the path of any file on the computer and press Enter. An existing file
// opens in Paseo's own file tab; a new path is created empty first. This tab then closes itself so the file takes its place.

type Rpc = PluginClientContext["rpc"];
let rpc: Rpc | null = null;

export function FileTabPanel({ workspaceId, theme, layout, tab }: PluginWorkspacePanelProps) {
  const t = useTokens(theme, layout.compact);
  const workspaceLayout = useWorkspaceLayout(workspaceId);
  const [path, setPath] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const typed = path.trim();

  // Paseo's file tab takes the place of this one.
  const openFile = (absolute: string) => {
    workspaceLayout.open({ panelId: "paseo/file", params: { path: absolute } }, { intent: "reveal" });
    workspaceLayout.close(tab.id);
  };
  const submit = async () => {
    if (!typed || busy) return;
    if (!rpc) return setMessage("Morphise is not connected to this host.");
    setBusy(true); setMessage(null);
    try {
      const found = await rpc(lookUpPath, { workspaceId, path: typed });
      if (!alive.current) return;
      if (!found.ok) return setMessage(found.reason);
      if (found.kind === "folder") return setMessage(`${found.path} is a folder. Add a file name after it.`);
      if (found.kind === "file") return openFile(found.path);
      const made = await rpc(createFile, { workspaceId, path: typed });
      if (!alive.current) return;
      if (made.ok) openFile(made.path);
      else setMessage(made.reason);
    } catch (error) { if (alive.current) setMessage(`Could not open ${typed}: ${error instanceof Error ? error.message : String(error)}`); }
    finally { if (alive.current) setBusy(false); }
  };

  return (
    <View style={{ flex: 1, padding: t.inset, gap: t.space.md, backgroundColor: theme.colors.surface0 }}>
      <Field t={t} value={path} onChangeText={(next) => { setPath(next); setMessage(null); }} onSubmit={() => void submit()} autoFocus icon="FileText" label="Open or create a file" accessibilityLabel="File path" placeholder="/Users/you/notes.md, ~/notes.md or src/app.ts" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm, flexWrap: "wrap" }}>
        <Button t={t} label={busy ? "Opening…" : "Open"} icon="FileText" variant="primary" disabled={!typed || busy} onPress={() => void submit()} />
        <Text style={[t.text.meta, { flexShrink: 1 }]}>Any file on this computer: a full path, a path starting with ~, or a path inside this workspace. A file that does not exist yet is created empty, with any missing folders.</Text>
      </View>
      {message ? <Text accessibilityRole="alert" style={t.text.danger}>{message}</Text> : null}
    </View>
  );
}

/** The File item in each workspace's + menu, and a Command Center item that opens it. */
export function registerFileTab(client: PluginClientContext) {
  rpc = client.rpc.bind(client) as Rpc;
  const removers = [
    client.addWorkspacePanel({ id: FILE_TAB_PANEL, title: "File", icon: "FilePlus", Component: FileTabPanel }),
    client.addCommandCenterItem({ id: "file-open-or-create", title: "Open or create a file", icon: "FilePlus", context: "workspace", keywords: ["file", "new file", "create", "open", "edit", "editor", "path"], onSelect: ({ workspaceLayout }) => { workspaceLayout.open({ panelId: FILE_TAB_PANEL }, { intent: "reveal" }); } }),
  ];
  return () => { removers.forEach((remove) => remove()); rpc = null; };
}
