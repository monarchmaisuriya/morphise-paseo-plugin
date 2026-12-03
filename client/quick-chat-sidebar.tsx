import { type AgentRef, type PluginSidebarViewProps, useAgent, useAgents, useHosts, useSettings } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { QUICK_CHAT_SORTS, QUICK_CHAT_WINDOWS, compareSidebarQuickChats, quickChatSidebarSettings, sidebarQuickChat, type QuickChatSidebarOptions } from "../shared/quick-chat-sidebar";
import { chatIndicator } from "../shared/chat-status";
import { formatElapsed } from "../shared/time-text";
import { STATUS_TITLES } from "../shared/arrange";
import { SidebarStatusMark } from "./sidebar-status-mark";
import { Button, Field, Icon, Select, type Tokens, useTokens } from "./ui/kit";

function QuickChatSidebarRow({ reference, props, now, hostLabel, t }: { reference: AgentRef; props: PluginSidebarViewProps; now: Date; hostLabel: string | null; t: Tokens }) {
  const chat = useAgent(reference, (agent) => ({ title: agent.title, provider: agent.provider, lastActivityAt: agent.lastActivityAt, status: agent.status, requiresAttention: agent.requiresAttention, attentionReason: agent.attentionReason }));
  if (!chat) return null;
  const title = chat.title || "Quick Chat", indicator = chatIndicator(chat);
  const at = Date.parse(chat.lastActivityAt), elapsed = Number.isFinite(at) && at <= +now ? formatElapsed(chat.lastActivityAt, now) : null;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open Quick Chat: ${title}${hostLabel ? ` on ${hostLabel}` : ""}`} accessibilityState={{ selected: props.active.agent?.key === reference.key }} onPress={() => props.navigation.openAgent(reference)} style={({ pressed }) => ({ height: 64, flexShrink: 0, marginHorizontal: 8, paddingHorizontal: 8, justifyContent: "center", gap: 4, borderRadius: 8, backgroundColor: pressed || props.active.agent?.key === reference.key ? t.c.surface2 : "transparent" })}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><SidebarStatusMark indicator={indicator} colors={t.c} now={+now} /><Text numberOfLines={1} style={[t.text.body, { flex: 1, minWidth: 0 }]}>{title}</Text>{elapsed ? <Text style={t.text.meta}>{elapsed}</Text> : null}</View>
    <Text numberOfLines={1} style={[t.text.meta, { paddingLeft: 22 }]}>{chat.provider} · {STATUS_TITLES[indicator]}{hostLabel ? ` · ${hostLabel}` : ""}</Text>
  </Pressable>;
}

export function QuickChatSidebarSection({ props, height, now }: { props: PluginSidebarViewProps; height: number; now: Date }) {
  const stored = useSettings(quickChatSidebarSettings), hosts = useHosts();
  const t = useTokens(props.theme, props.layout.compact);
  const [expanded, setExpanded] = useState(false), [collapsed, setCollapsed] = useState(false);
  const ready = stored.status === "ready", options = ready ? stored.values : null;
  const eligible = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, "all", +now) });
  const chats = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, options.window, +now), orderBy: compareSidebarQuickChats(options?.sort ?? "recent", +now) });
  useEffect(() => setExpanded(false), [options?.count, options?.sort, options?.window, options?.enabled]);
  if (!ready || !options?.enabled || !eligible.length) return null;
  const shown = expanded ? chats : chats.slice(0, options.count), more = chats.length > options.count;
  const controls = more ? 88 : 44;
  const budget = Math.max(0, Math.min(options.count * 64 + controls, height * 0.35));
  const windowLabel = QUICK_CHAT_WINDOWS.find((item) => item.value === options.window)!.label;
  if (budget < 44) return null;
  if (budget < controls + 44) return <View testID="quick-chat-sidebar-section" accessibilityLabel="Quick Chats: sidebar is too short for the list. Use the Quick Chat shortcut or increase the window height." style={{ height: 44, flexShrink: 0, paddingHorizontal: 16, justifyContent: "center" }}><Text numberOfLines={1} style={t.text.meta}>Quick Chats · {chats.length} · increase window height</Text></View>;
  return <View testID="quick-chat-sidebar-section" style={{ height: collapsed ? Math.min(44, budget) : budget, minHeight: 0, flexShrink: 0, overflow: "hidden" }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} Quick Chats`} accessibilityState={{ expanded: !collapsed }} onPress={() => setCollapsed(!collapsed)} style={{ height: 44, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16 }}><Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={14} color={t.c.foregroundMuted} /><Text style={[t.text.label, { flexShrink: 1 }]}>Quick Chats</Text><Text style={t.text.meta}>{chats.length}</Text>{options.window !== "all" ? <Text numberOfLines={1} style={[t.text.meta, { flexShrink: 1, marginLeft: "auto" }]}>{windowLabel}</Text> : null}</Pressable>
    {!collapsed ? <><ScrollView testID="quick-chat-sidebar-scroll" accessibilityLabel="Quick Chats list" nestedScrollEnabled style={{ flex: 1, minHeight: 0 }}>
      {shown.length ? shown.map((reference) => <QuickChatSidebarRow key={reference.key} reference={reference} props={props} now={now} hostLabel={hosts.length > 1 ? hosts.find((host) => host.serverId === reference.hostId)?.label ?? reference.hostId : null} t={t} />) : <Text style={[t.text.meta, { paddingHorizontal: 16, paddingVertical: 8 }]}>No Quick Chats active in the last {windowLabel.toLowerCase()}. Older chats remain in Quick Chat.</Text>}
    </ScrollView>{more ? <Pressable accessibilityRole="button" accessibilityLabel={expanded ? "Show fewer Quick Chats" : `Show ${chats.length - options.count} more Quick Chats`} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={{ height: 44, flexShrink: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8 }}><Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={14} color={t.c.foregroundMuted} /><Text style={t.text.meta}>{expanded ? "Show less" : `Show more · ${chats.length - options.count}`}</Text></Pressable> : null}</> : null}
  </View>;
}

export function QuickChatSidebarPreferences({ t }: { t: Tokens }) {
  const stored = useSettings(quickChatSidebarSettings);
  const [draft, setDraft] = useState<Partial<QuickChatSidebarOptions> | null>(null), [count, setCount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null), [feedback, setFeedback] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  if (stored.status !== "ready") return <View style={{ paddingVertical: 20 }}><Text style={t.text.heading}>Sidebar · on this device</Text><Text accessibilityRole={stored.status === "loading" ? undefined : "alert"} style={t.text.meta}>{stored.status === "loading" ? "Loading sidebar preferences…" : "Sidebar preferences are unavailable. Existing values have not been overwritten."}</Text></View>;
  const values = { ...stored.values, ...draft }, disabled = busy || stored.saving;
  const change = (patch: Partial<QuickChatSidebarOptions>) => { if (disabled) return; setDraft({ ...draft, ...patch }); setFeedback(null); };
  const save = async () => {
    if (pending.current || disabled) return;
    const text = count ?? String(values.count);
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 20) { setError("Choose a whole number from 1 to 20 before Show more."); return; }
    pending.current = true; setBusy(true); setError(null); setFeedback(null);
    try {
      const ok = await stored.save({ ...stored.values, ...draft, count: Number(text) }, stored.revision);
      if (!ok) setError("Sidebar preferences were not saved. Review the current settings and try again.");
      else { setDraft(null); setCount(null); setFeedback("Sidebar preferences saved on this device."); }
    } catch (error) { setError(String(error)); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={{ gap: 12, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
    <Text style={t.text.heading}>Sidebar · on this device</Text><Text style={t.text.meta}>Quick Chats appear above Morphise's sidebar filters. Show more scrolls inside the same responsive height. Hiding older chats does not archive them. The full Quick Chat screen and rail shortcut stay available.</Text>
    <Button t={t} label={values.enabled ? "Show Quick Chats in sidebar: on" : "Show Quick Chats in sidebar: off"} disabled={disabled} onPress={() => change({ enabled: !values.enabled })} />
    <Field t={t} label="Chats before Show more" accessibilityLabel="Quick Chats before Show more" numeric value={count ?? String(values.count)} onChangeText={(value) => { setCount(value); setFeedback(null); }} disabled={disabled} maxLength={3} hint="1 to 20 chats. Default: 3." />
    <View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 12 }}><Select t={t} label="Quick Chats sort" value={values.sort} options={QUICK_CHAT_SORTS} onChange={(sort) => change({ sort })} /><Select t={t} label="Last active within" value={values.window} options={QUICK_CHAT_WINDOWS} onChange={(window) => change({ window })} /></View>
    <View style={{ alignSelf: "flex-start" }}><Button t={t} label="Save sidebar preferences" disabled={disabled} onPress={() => void save()} /></View>
    {feedback ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{feedback}</Text> : null}{error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
  </View>;
}
