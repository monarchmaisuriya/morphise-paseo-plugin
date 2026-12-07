import { type AgentRef, type PluginSidebarViewProps, useAgents, useSettings } from "@getpaseo/plugin/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { QUICK_CHAT_ACTIVITIES, QUICK_CHAT_SORTS, QUICK_CHAT_WINDOWS, compareSidebarQuickChats, quickChatActivity, type QuickChatActivity, quickChatSidebarSettings, sidebarQuickChat, type QuickChatSidebarOptions, type SidebarQuickChat } from "../shared/quick-chat-sidebar";
import { statusColor, withAlpha } from "./ui/hues";
import { Button, Icon, IconButton, Select, type Tokens, useTokens } from "./ui/kit";
import { screenOpener } from "./dispatch";
import { quickChatStartParams } from "./quick-chat-start";
import { SectionCount, SectionTitle } from "./sidebar-accordion";
import { useValue } from "./profile-store";

export function QuickChatSidebarSection({ props, height, now, renderRow, initiallyCollapsed = false, waitingForPermission = () => false }: { props: PluginSidebarViewProps; height: number; now: Date; renderRow(reference: AgentRef, previewVisible: boolean): ReactNode; initiallyCollapsed?: boolean; waitingForPermission?(hostId: string, agentId: string): boolean }) {
  const stored = useSettings(quickChatSidebarSettings);
  const openScreen = useValue(screenOpener);
  const t = useTokens(props.theme, props.layout.compact);
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [headingHovered, setHeadingHovered] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [offset, setOffset] = useState(0);
  const ready = stored.status === "ready", options = ready ? stored.values : null;
  const eligible = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, "all", +now) });
  // Snapshot queries rerun between display-clock ticks; new activity must use the current clock.
  const chats = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, options.window, Math.max(+now, Date.now())), orderBy: (left, right) => compareSidebarQuickChats(options?.sort ?? "recent", Math.max(+now, Date.now()))(left, right) });
  const activity = (chat: Parameters<typeof quickChatActivity>[0] & SidebarQuickChat) => !!options?.enabled && sidebarQuickChat(chat, options.window, Math.max(+now, Date.now())) ? quickChatActivity(chat, waitingForPermission(chat.hostId, chat.id)) : null;
  const counts = { waiting: useAgents({ where: (chat) => activity(chat) === "waiting" }).length, failed: useAgents({ where: (chat) => activity(chat) === "failed" }).length, working: useAgents({ where: (chat) => activity(chat) === "working" }).length, unread: useAgents({ where: (chat) => activity(chat) === "unread" }).length };
  useEffect(() => { setOffset(0); scroll.current?.scrollTo({ y: 0, animated: false }); }, [collapsed, options?.sort, options?.window]);
  if (!ready || !options?.enabled || !eligible.length) return null;
  const headerHeight = props.layout.compact ? 44 : 36;
  const rowHeight = 52;
  const controls = headerHeight + 4;
  const budget = Math.max(0, Math.min(5 * rowHeight + controls, height * 0.5));
  const windowLabel = QUICK_CHAT_WINDOWS.find((item) => item.value === options.window)!.label;
  if (budget < 44) return null;
  if (budget < controls + 44) return <View testID="quick-chat-sidebar-section" accessibilityLabel="Quick Chats: sidebar is too short for the list. Use the Quick Chat shortcut or increase the window height." style={{ height: 44, flexShrink: 0, paddingHorizontal: 16, justifyContent: "center" }}><Text numberOfLines={1} style={t.text.meta}>Quick Chats · {chats.length} · increase window height</Text></View>;
  return <View testID="quick-chat-sidebar-section" style={{ height: collapsed ? Math.min(headerHeight + 4, budget) : budget, minHeight: 0, flexShrink: 0, overflow: "hidden" }}>
    <View testID="quick-chat-accordion-header" style={{ height: headerHeight, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 4, marginHorizontal: 8, borderRadius: 8, backgroundColor: t.c.surface1 }}><Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} Quick Chats`} accessibilityState={{ expanded: !collapsed }} onHoverIn={() => setHeadingHovered(true)} onHoverOut={() => setHeadingHovered(false)} onPress={() => setCollapsed(!collapsed)} style={({ pressed }) => ({ flex: 1, minWidth: 0, height: headerHeight, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, borderRadius: 6, backgroundColor: pressed || headingHovered ? t.c.surface2 : "transparent" })}><Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={t.c.foregroundMuted} /><SectionTitle t={t} title="Quick Chats" />{chats.length > 0 ? <SectionCount t={t} count={chats.length} testID="quick-chat-sidebar-count" /> : null}{QUICK_CHAT_ACTIVITIES.map((kind) => counts[kind] ? <ActivityPill key={kind} t={t} kind={kind} count={counts[kind]} /> : null)}{options.window !== "all" ? <Text numberOfLines={1} style={[t.text.meta, { flexShrink: 1, marginLeft: "auto" }]}>{windowLabel}</Text> : null}</Pressable><IconButton t={t} size="sm" icon="Plus" label="New Quick Chat" disabled={!openScreen} onPress={() => openScreen?.({ screenId: "quick-chat", params: quickChatStartParams() })} /><IconButton t={t} size="sm" icon="ArrowUpRight" label="Open Quick Chat" disabled={!openScreen} onPress={() => openScreen?.({ screenId: "quick-chat" })} /></View>
    {!collapsed ? <><ScrollView ref={scroll} testID="quick-chat-sidebar-scroll" accessibilityLabel="Quick Chats list" nestedScrollEnabled scrollEventThrottle={16} onScroll={(event) => setOffset(Math.max(0, event.nativeEvent.contentOffset.y))} style={{ flex: 1, minHeight: 0, marginTop: 4 }}>
       {chats.length ? chats.map((reference, index) => <View key={reference.key} style={{ height: rowHeight }}>{renderRow(reference, index >= Math.floor(offset / rowHeight) && index < Math.floor(offset / rowHeight) + Math.min(12, Math.ceil((budget - controls) / rowHeight) + 1))}</View>) : <Text style={[t.text.meta, { paddingHorizontal: 16, paddingVertical: 8 }]}>No Quick Chats active in the last {windowLabel.toLowerCase()}. Older chats remain in Quick Chat.</Text>}
    </ScrollView></> : null}
  </View>;
}

// Live counts beside the header's total, in the colours of the rows' own status marks: waiting, failed, working, and finished but
// not yet seen.
const PILL: Record<QuickChatActivity, { status: "needs_input" | "failed" | "running" | "attention"; label(count: number): string; text(count: number): string }> = {
  waiting: { status: "needs_input", label: (count) => `${count} waiting for you`, text: (count) => `${count} waiting` },
  failed: { status: "failed", label: (count) => `${count} failed`, text: (count) => String(count) },
  working: { status: "running", label: (count) => `${count} working`, text: (count) => String(count) },
  unread: { status: "attention", label: (count) => `${count} finished, not yet seen`, text: (count) => String(count) },
};
function ActivityPill({ t, kind, count }: { t: Tokens; kind: QuickChatActivity; count: number }) {
  const pill = PILL[kind];
  const color = statusColor(t.c, pill.status);
  return <View testID={`quick-chat-sidebar-${kind}`} accessibilityLabel={pill.label(count)} style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 16, paddingHorizontal: 6, borderRadius: 8, flexShrink: kind === "waiting" ? 1 : 0, minWidth: 0, backgroundColor: withAlpha(color, 0.14) ?? t.c.surface2 }}>
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
    <Text numberOfLines={1} style={{ color, fontSize: 10, fontWeight: "600" }}>{pill.text(count)}</Text>
  </View>;
}

export function QuickChatSidebarPreferences({ t }: { t: Tokens }) {
  const stored = useSettings(quickChatSidebarSettings);
  const [draft, setDraft] = useState<Partial<QuickChatSidebarOptions> | null>(null);
  const [error, setError] = useState<string | null>(null), [feedback, setFeedback] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  if (stored.status !== "ready") return <View style={{ paddingVertical: 20 }}><Text style={t.text.heading}>Sidebar · on this device</Text><Text accessibilityRole={stored.status === "loading" ? undefined : "alert"} style={t.text.meta}>{stored.status === "loading" ? "Loading sidebar preferences…" : "Sidebar preferences are unavailable. Existing values have not been overwritten."}</Text></View>;
  const values = { ...stored.values, ...draft }, disabled = busy || stored.saving;
  const change = (patch: Partial<QuickChatSidebarOptions>) => { if (disabled) return; setDraft({ ...draft, ...patch }); setFeedback(null); };
  const save = async () => {
    if (pending.current || disabled) return;
    pending.current = true; setBusy(true); setError(null); setFeedback(null);
    try {
      const ok = await stored.save({ ...stored.values, ...draft }, stored.revision);
      if (!ok) setError("Sidebar preferences were not saved. Review the current settings and try again.");
      else { setDraft(null); setFeedback("Sidebar preferences saved on this device."); }
    } catch (error) { setError(String(error)); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={{ gap: 12, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
    <Text style={t.text.heading}>Sidebar · on this device</Text><Text style={t.text.meta}>Quick Chats appear in a collapsible bottom section below the workspace list. All matching chats are available by scrolling inside the fixed responsive height. Filtering older chats does not archive them. The full Quick Chat screen and rail shortcut stay available.</Text>
    <Button t={t} label={values.enabled ? "Show Quick Chats in sidebar: on" : "Show Quick Chats in sidebar: off"} disabled={disabled} onPress={() => change({ enabled: !values.enabled })} />
    <View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 12 }}><Select t={t} label="Quick Chats sort" value={values.sort} options={QUICK_CHAT_SORTS} onChange={(sort) => change({ sort })} /><Select t={t} label="Last active within" value={values.window} options={QUICK_CHAT_WINDOWS} onChange={(window) => change({ window })} /></View>
    <View style={{ alignSelf: "flex-start" }}><Button t={t} label="Save sidebar preferences" disabled={disabled} onPress={() => void save()} /></View>
    {feedback ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{feedback}</Text> : null}{error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
  </View>;
}
