import { type AgentRef, type PluginSidebarViewProps, useAgents, useSettings } from "@getpaseo/plugin/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { QUICK_CHAT_SORTS, QUICK_CHAT_WINDOWS, compareSidebarQuickChats, quickChatSidebarSettings, sidebarQuickChat, type QuickChatSidebarOptions } from "../shared/quick-chat-sidebar";
import { Button, Field, Icon, IconButton, Select, type Tokens, useTokens } from "./ui/kit";
import { screenOpener } from "./dispatch";
import { useValue } from "./profile-store";

export function QuickChatSidebarSection({ props, height, now, renderRow, initiallyCollapsed = false }: { props: PluginSidebarViewProps; height: number; now: Date; renderRow(reference: AgentRef, previewVisible: boolean): ReactNode; initiallyCollapsed?: boolean }) {
  const stored = useSettings(quickChatSidebarSettings);
  const openScreen = useValue(screenOpener);
  const t = useTokens(props.theme, props.layout.compact);
  const [expanded, setExpanded] = useState(false), [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [headingHovered, setHeadingHovered] = useState(false), [moreHovered, setMoreHovered] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [offset, setOffset] = useState(0);
  const ready = stored.status === "ready", options = ready ? stored.values : null;
  const eligible = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, "all", +now) });
  // Snapshot queries rerun between display-clock ticks; new activity must use the current clock.
  const chats = useAgents({ where: (chat) => !!options?.enabled && sidebarQuickChat(chat, options.window, Math.max(+now, Date.now())), orderBy: (left, right) => compareSidebarQuickChats(options?.sort ?? "recent", Math.max(+now, Date.now()))(left, right) });
  useEffect(() => setExpanded(false), [options?.count, options?.sort, options?.window, options?.enabled]);
  useEffect(() => { setOffset(0); scroll.current?.scrollTo({ y: 0, animated: false }); }, [expanded, collapsed, options?.count, options?.sort, options?.window]);
  if (!ready || !options?.enabled || !eligible.length) return null;
  const shown = expanded ? chats : chats.slice(0, options.count), more = chats.length > options.count;
  const headerHeight = props.layout.compact ? 44 : 36;
  const rowHeight = 52;
  const controls = headerHeight + 4 + (more ? 44 : 0);
  const budget = Math.max(0, Math.min(options.count * rowHeight + controls, height * 0.35));
  const windowLabel = QUICK_CHAT_WINDOWS.find((item) => item.value === options.window)!.label;
  if (budget < 44) return null;
  if (budget < controls + 44) return <View testID="quick-chat-sidebar-section" accessibilityLabel="Quick Chats: sidebar is too short for the list. Use the Quick Chat shortcut or increase the window height." style={{ height: 44, flexShrink: 0, paddingHorizontal: 16, justifyContent: "center" }}><Text numberOfLines={1} style={t.text.meta}>Quick Chats · {chats.length} · increase window height</Text></View>;
  return <View testID="quick-chat-sidebar-section" style={{ height: collapsed ? Math.min(headerHeight + 4, budget) : budget, minHeight: 0, flexShrink: 0, overflow: "hidden" }}>
    <View testID="quick-chat-accordion-header" style={{ height: headerHeight, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 4, marginHorizontal: 8, borderRadius: 8, backgroundColor: t.c.surface1 }}><Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} Quick Chats`} accessibilityState={{ expanded: !collapsed }} onHoverIn={() => setHeadingHovered(true)} onHoverOut={() => setHeadingHovered(false)} onPress={() => setCollapsed(!collapsed)} style={({ pressed }) => ({ flex: 1, minWidth: 0, height: headerHeight, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, borderRadius: 6, backgroundColor: pressed || headingHovered ? t.c.surface2 : "transparent" })}><Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={t.c.foregroundMuted} /><Text style={{ color: t.c.foregroundMuted, fontSize: 12, fontWeight: "600", letterSpacing: 0.2 }}>Quick Chats</Text>{chats.length > 0 ? <View testID="quick-chat-sidebar-count" style={{ minWidth: 18, height: 16, paddingHorizontal: 5, borderRadius: 8, backgroundColor: t.c.surface2, alignItems: "center", justifyContent: "center" }}><Text style={{ color: t.c.foregroundMuted, fontSize: 10, fontWeight: "600" }}>{chats.length}</Text></View> : null}{options.window !== "all" ? <Text numberOfLines={1} style={[t.text.meta, { flexShrink: 1, marginLeft: "auto" }]}>{windowLabel}</Text> : null}</Pressable><IconButton t={t} size="sm" icon="Plus" label="New Quick Chat" disabled={!openScreen} onPress={() => openScreen?.({ screenId: "quick-chat", params: { intent: "new" } })} /><IconButton t={t} size="sm" icon="ArrowUpRight" label="Open Quick Chat" disabled={!openScreen} onPress={() => openScreen?.({ screenId: "quick-chat" })} /></View>
    {!collapsed ? <><ScrollView ref={scroll} testID="quick-chat-sidebar-scroll" accessibilityLabel="Quick Chats list" nestedScrollEnabled scrollEventThrottle={16} onScroll={(event) => setOffset(Math.max(0, event.nativeEvent.contentOffset.y))} style={{ flex: 1, minHeight: 0, marginTop: 4 }}>
      {shown.length ? shown.map((reference, index) => <View key={reference.key} style={{ height: rowHeight }}>{renderRow(reference, index >= Math.floor(offset / rowHeight) && index < Math.floor(offset / rowHeight) + Math.min(12, Math.ceil((budget - controls) / rowHeight) + 1))}</View>) : <Text style={[t.text.meta, { paddingHorizontal: 16, paddingVertical: 8 }]}>No Quick Chats active in the last {windowLabel.toLowerCase()}. Older chats remain in Quick Chat.</Text>}
    </ScrollView>{more ? <Pressable accessibilityRole="button" accessibilityLabel={expanded ? "Show fewer Quick Chats" : `Show ${chats.length - options.count} more Quick Chats`} accessibilityState={{ expanded }} onHoverIn={() => setMoreHovered(true)} onHoverOut={() => setMoreHovered(false)} onPress={() => setExpanded(!expanded)} style={{ height: 44, flexShrink: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, marginHorizontal: 8, borderRadius: 8, gap: 8, backgroundColor: moreHovered ? t.c.surface2 : "transparent" }}><Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={14} color={t.c.foregroundMuted} /><Text style={t.text.meta}>{expanded ? "Show less" : `Show more · ${chats.length - options.count}`}</Text></Pressable> : null}</> : null}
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
    <Text style={t.text.heading}>Sidebar · on this device</Text><Text style={t.text.meta}>Quick Chats appear in a collapsible bottom section below the workspace list. Show more scrolls inside the same responsive height. Hiding older chats does not archive them. The full Quick Chat screen and rail shortcut stay available.</Text>
    <Button t={t} label={values.enabled ? "Show Quick Chats in sidebar: on" : "Show Quick Chats in sidebar: off"} disabled={disabled} onPress={() => change({ enabled: !values.enabled })} />
    <Field t={t} label="Chats before Show more" accessibilityLabel="Quick Chats before Show more" numeric value={count ?? String(values.count)} onChangeText={(value) => { setCount(value); setFeedback(null); }} disabled={disabled} maxLength={3} hint="1 to 20 chats. Default: 3." />
    <View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 12 }}><Select t={t} label="Quick Chats sort" value={values.sort} options={QUICK_CHAT_SORTS} onChange={(sort) => change({ sort })} /><Select t={t} label="Last active within" value={values.window} options={QUICK_CHAT_WINDOWS} onChange={(window) => change({ window })} /></View>
    <View style={{ alignSelf: "flex-start" }}><Button t={t} label="Save sidebar preferences" disabled={disabled} onPress={() => void save()} /></View>
    {feedback ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{feedback}</Text> : null}{error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
  </View>;
}
