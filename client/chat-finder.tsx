import { type PluginAgentPanelProps, type PluginClientContext, useRpc } from "@getpaseo/plugin/client";
import { ComposerPill, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { findChatMessages } from "../shared/chat-finder";
import { Button, Field, useTokens } from "./ui/kit";
import { Row } from "./activities-parts";

export function Finder({ theme, layout, host, params, navigation }: PluginAgentPanelProps) {
  const t = useTokens(theme, layout.compact);
  const toast = useToast();
  const rpc = useRpc(findChatMessages);
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [allChats, setAllChats] = useState(false);
  const [includeReplies, setIncludeReplies] = useState(false);
  const [selected, select] = useState<{ agentId: string; seq: number } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const input = { agentId: params.agentId, query: term, allChats, includeReplies };
  const found = useQuery({ queryKey: ["morphise-chat-finder", host.id, input], queryFn: () => rpc(input), enabled: term === query.trim() && (!allChats || !!term), retry: false, gcTime: 0, refetchOnWindowFocus: false });
  const message = found.data?.hits.find((hit) => hit.agentId === selected?.agentId && hit.seq === selected.seq);
  const open = (agentId: string) => navigation?.openAgent({ agentId });
  return <View style={{ flex: 1, padding: t.inset, gap: t.space.sm }}>
    {message ? <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}><Button t={t} label="Back to results" onPress={() => select(null)} /><Button t={t} label="Copy message" onPress={() => void copyText(message.text).then(() => toast.show("Copied"), (error: unknown) => toast.error(String(error)))} />{navigation ? <Button t={t} label="Open chat" onPress={() => open(message.agentId)} /> : null}</View>
      <ScrollView contentContainerStyle={{ gap: t.space.md }}>
        <Text style={t.text.heading}>{message.chat}</Text>
        {message.before ? <Text selectable style={t.text.meta}>Previous message{"\n"}{message.before}</Text> : null}
        <Text selectable style={t.text.body}>{message.text}</Text>
        {message.after ? <Text selectable style={t.text.meta}>Next message{"\n"}{message.after}</Text> : null}
      </ScrollView>
    </> : <>
      <Field t={t} accessibilityLabel="Search chat messages" placeholder="Search chat messages" icon="Search" plain maxLength={200} value={query} onChangeText={(text) => { select(null); setQuery(text); }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
        <Button t={t} label={allChats ? "All chats" : "This chat"} icon="ChevronDown" onPress={() => { select(null); setAllChats(!allChats); }} />
        <Button t={t} label={includeReplies ? "Prompts and replies" : "My messages"} icon="ChevronDown" onPress={() => { select(null); setIncludeReplies(!includeReplies); }} />
      </View>
      {allChats && !query.trim() ? <Text style={t.text.meta}>Enter words to search recent chats on this host.</Text> : found.isError ? <Text accessibilityRole="alert" style={t.text.danger}>Could not read chat history. <Text onPress={() => void found.refetch()}>Try again</Text></Text> : found.isFetching || term !== query.trim() ? <Text style={t.text.meta}>Searching recent messages…</Text> : found.data ? <>
        <Text style={t.text.meta}>{found.data.hits.length ? `${found.data.hits.length} results` : "No matching messages"} · {found.data.chatsRead} chats read{found.data.limited ? " · Recent history only" : ""}{found.data.failed ? ` · ${found.data.failed} unreadable` : ""}</Text>
        <ScrollView keyboardShouldPersistTaps="handled">{found.data.hits.map((hit) => <Row key={`${hit.agentId}:${hit.seq}`} t={t} onPress={() => select(hit)} label={`Read ${hit.role === "user" ? "prompt" : "reply"} in ${hit.chat}`}><View style={{ flex: 1, minWidth: 0 }}><Text style={t.text.meta} numberOfLines={1}>{hit.chat} · {hit.role === "user" ? "You" : "Agent"}</Text><Text style={t.text.body} numberOfLines={3}>{hit.text}</Text></View></Row>)}</ScrollView>
      </> : null}
    </>}
  </View>;
}

export function registerChatFinderClient(client: PluginClientContext) {
  const open = (workspaceId: string, agentId: string) => { client.workspaceLayout(workspaceId).open({ panelId: "chat-finder", params: { agentId } }); };
  const stops = [
    client.addAgentPanel({ id: "chat-finder", title: "Chat Finder", icon: "Search", Component: (props) => <Finder key={props.params.agentId} {...props} /> }),
    ...(client.addComposerPillItem ? [client.addComposerPillItem({ id: "chat-finder", title: "Chat Finder", Component: ({ agentId, workspaceId }) => workspaceId && agentId ? <ComposerPill icon="Search" label="Find" title="Chat Finder" onPress={() => open(workspaceId, agentId)} /> : null })] : []),
    client.addCommandCenterItem({ id: "find-chat-messages", title: "Find chat messages", icon: "Search", context: "agent", onSelect: ({ agent, workspaceLayout }) => { workspaceLayout.open({ panelId: "chat-finder", params: { agentId: agent.id } }); } }),
  ];
  return () => stops.reverse().forEach((stop) => stop());
}
