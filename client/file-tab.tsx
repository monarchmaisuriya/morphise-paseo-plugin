import { useWorkspaceLayout, type PluginClientContext, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { createFile, FILE_TAB_PANEL, listFiles, matchFiles } from "../shared/file-tab";
import { Button, Field, MenuItem, useTokens } from "./ui/kit";

// The File item in a workspace's + menu (shared/file-tab.ts): type to find a file and open it, or type a new path and create it. Either
// opens Paseo's own file tab, which edits it, and this tab closes itself so the file takes its place.

type Rpc = PluginClientContext["rpc"];
let rpc: Rpc | null = null;

export function FileTabPanel({ workspaceId, theme, layout, tab }: PluginWorkspacePanelProps) {
  const t = useTokens(theme, layout.compact);
  const workspaceLayout = useWorkspaceLayout(workspaceId);
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<{ list: string[]; truncated: boolean } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = async () => {
    if (!rpc) return setMessage("Morphise is not connected to this host.");
    setMessage(null);
    try {
      const result = await rpc(listFiles, { workspaceId });
      if (!alive.current) return;
      if (result.ok) setFiles({ list: result.files, truncated: result.truncated });
      else { setFiles({ list: [], truncated: false }); setMessage(result.reason); }
    } catch (error) { if (alive.current) setMessage(`Could not list the workspace's files: ${error instanceof Error ? error.message : String(error)}`); }
  };
  useEffect(() => { void load(); }, [workspaceId]);

  const matches = useMemo(() => (files ? matchFiles(files.list, query, 60) : []), [files, query]);
  const typed = query.trim();
  const exact = !!files && files.list.includes(typed.replace(/\\/g, "/").replace(/^\.\//, ""));

  // Paseo's file tab takes the place of this one.
  const openFile = (path: string) => {
    workspaceLayout.open({ panelId: "paseo/file", params: { path } }, { intent: "reveal" });
    workspaceLayout.close(tab.id);
  };
  const create = async () => {
    if (!rpc || !typed || busy) return;
    setBusy(true); setMessage(null);
    try {
      const result = await rpc(createFile, { workspaceId, path: typed });
      if (!alive.current) return;
      if (result.ok) openFile(result.path);
      else setMessage(result.reason);
    } catch (error) { if (alive.current) setMessage(`Could not create ${typed}: ${error instanceof Error ? error.message : String(error)}`); }
    finally { if (alive.current) setBusy(false); }
  };
  const submit = () => {
    if (exact || (matches.length === 1 && typed)) return openFile(exact ? typed.replace(/\\/g, "/").replace(/^\.\//, "") : matches[0]!);
    if (typed) void create();
  };

  return (
    <View style={{ flex: 1, padding: t.inset, gap: t.space.md, backgroundColor: theme.colors.surface0 }}>
      <Field t={t} value={query} onChangeText={setQuery} onSubmit={submit} autoFocus icon="Search" label="Open or create a file" accessibilityLabel="File path" placeholder="Type a file name or a path, such as src/notes.md" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm, flexWrap: "wrap" }}>
        <Button t={t} label={typed ? (exact ? `Open ${typed}` : `Create ${typed}`) : "Create a file"} icon={exact ? "FileText" : "FilePlus"} variant="primary" disabled={!typed || busy} onPress={submit} />
        <Text style={t.text.meta}>{exact ? "Enter opens it." : typed ? "Enter creates it as an empty file in this workspace, with any missing folders." : "Type to find a file or name a new one."}</Text>
      </View>
      {message ? <Text accessibilityRole="alert" style={t.text.danger}>{message}</Text> : null}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }} keyboardShouldPersistTaps="handled">
        {files === null ? <Text style={t.text.meta}>Listing the workspace's files…</Text>
          : matches.length === 0 ? <Text style={t.text.meta}>{files.list.length ? `No file matches "${typed}".` : "No files found in this workspace."}</Text>
          : matches.map((path) => <MenuItem key={path} t={t} icon="FileText" label={path} spokenLabel={`Open ${path}`} onPress={() => openFile(path)} />)}
        {files?.truncated ? <Text style={[t.text.meta, { paddingTop: t.space.sm }]}>Only the first 50,000 files are listed; type more of the path to narrow it.</Text> : null}
      </ScrollView>
    </View>
  );
}

/** The File item in each workspace's + menu, and a Command Center item that opens it. */
export function registerFileTab(client: PluginClientContext) {
  rpc = client.rpc.bind(client) as Rpc;
  const removers = [
    client.addWorkspacePanel({ id: FILE_TAB_PANEL, title: "File", icon: "FilePlus", Component: FileTabPanel }),
    client.addCommandCenterItem({ id: "file-open-or-create", title: "Open or create a file", icon: "FilePlus", context: "workspace", keywords: ["file", "new file", "create", "open", "edit", "editor"], onSelect: ({ workspaceLayout }) => { workspaceLayout.open({ panelId: FILE_TAB_PANEL }, { intent: "reveal" }); } }),
  ];
  return () => { removers.forEach((remove) => remove()); rpc = null; };
}
