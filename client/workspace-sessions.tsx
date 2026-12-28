import { type PluginClientContext, type PluginWorkspacePanelProps, useRpc } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { renameAgent, AGENT_TITLE_MAX } from "../shared/agent-actions";
import { chatWords, listWorkspaceSessions, matchesChatWords } from "../shared/chat-finder";
import { Button, Field, IconButton, useTokens, type Tokens } from "./ui/kit";
import { Row } from "./activities-parts";

function SessionRow({ t, agent, open, refresh }: { t: Tokens; agent: { id: string; title: string | null; status: string; archived: boolean }; open?: () => void; refresh(): void }) {
  const rename = useRpc(renameAgent);
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const title = agent.title?.trim() || "Untitled chat";
  const save = async () => {
    if (!draft?.trim() || saving) return;
    setSaving(true);
    try {
      const result = await rename({ agentId: agent.id, title: draft.trim() });
      if (!result.ok) throw new Error(result.error);
      setDraft(null);
      refresh();
    } catch (error) { toast.error(String(error)); }
    finally { setSaving(false); }
  };
  return <View>
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1, minWidth: 0 }}><Row t={t} label={`Open ${title}`} onPress={open}><View style={{ flex: 1, minWidth: 0 }}><Text style={t.text.body} numberOfLines={1}>{title}</Text><Text style={t.text.meta}>{agent.archived ? "Archived" : agent.status}</Text></View></Row></View>
      <IconButton t={t} size="sm" icon="Copy" label={`Copy title: ${title}`} onPress={() => void copyText(title).then(() => toast.show("Copied"), (error: unknown) => toast.error(String(error)))} />
      <IconButton t={t} size="sm" icon="Pencil" label={`Rename ${title}`} onPress={() => setDraft(agent.title ?? "")} />
    </View>
    {draft !== null ? <View style={{ gap: t.space.xs }}><Field t={t} value={draft} onChangeText={setDraft} label="New title" maxLength={AGENT_TITLE_MAX} disabled={saving} onSubmit={() => void save()} /><View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}><Button t={t} label="Save title" disabled={saving || !draft.trim()} onPress={() => void save()} /><Button t={t} label="Cancel" disabled={saving} onPress={() => setDraft(null)} /></View></View> : null}
  </View>;
}

const FILTERS = ["All", "Running", "Idle", "Archived"] as const;

export function WorkspaceSessions({ workspaceId, host, theme, layout, navigation }: PluginWorkspacePanelProps) {
  const t = useTokens(theme, layout.compact);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<typeof FILTERS[number]>("All");
  const words = chatWords(query);
  const rpc = useRpc(listWorkspaceSessions);
  const list = useQuery({ queryKey: ["morphise-sessions", host.id, workspaceId], queryFn: () => rpc({ workspaceId }), retry: false, refetchInterval: 15000 });
  const sessions = (list.data?.sessions ?? []).filter((agent) => {
    if (!matchesChatWords(agent.title || "Untitled chat", words)) return false;
    if (filter === "Archived") return agent.archived;
    if (filter === "Running") return !agent.archived && agent.status === "running";
    if (filter === "Idle") return !agent.archived && agent.status !== "running";
    return true;
  });
  return <View style={{ flex: 1, gap: t.space.sm, padding: t.inset }}>
    <Field t={t} value={query} onChangeText={setQuery} accessibilityLabel="Search session titles" placeholder="Search session titles" icon="Search" plain />
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>{FILTERS.map((value) => <Button key={value} t={t} label={value} icon={value === filter ? "Check" : undefined} onPress={() => setFilter(value)} />)}</View>
    {list.data?.limited ? <Text style={t.text.meta}>Showing the 200 most recently updated sessions.</Text> : null}
    <ScrollView keyboardShouldPersistTaps="handled">{list.isError ? <Button t={t} label="Could not load sessions. Try again" onPress={() => void list.refetch()} /> : list.isPending ? <Text style={t.text.meta}>Loading sessions…</Text> : sessions.length ? sessions.map((agent) => <SessionRow key={agent.id} t={t} agent={agent} refresh={() => void list.refetch()} open={navigation ? () => navigation.openAgent({ agentId: agent.id }) : undefined} />) : <Text style={t.text.meta}>No matching sessions in this workspace.</Text>}</ScrollView>
  </View>;
}

export function registerWorkspaceSessions(client: PluginClientContext) {
  const panel = client.addWorkspacePanel({ id: "workspace-sessions", title: "Sessions", icon: "MessagesSquare", locations: ["explorer", "workspace"], Component: WorkspaceSessions });
  const command = client.addCommandCenterItem({ id: "workspace-sessions", title: "Open workspace sessions", icon: "MessagesSquare", context: "workspace", onSelect: ({ workspaceLayout }) => { workspaceLayout.open({ panelId: "workspace-sessions" }, { placement: { type: "explorer" } }); } });
  return () => { command(); panel(); };
}
