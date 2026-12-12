import type { PluginClientContext, PluginSidebarItemProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useAgents, useHosts, useSettings, useWorkspaces } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { STATUS_DEFAULTS, STATUS_LABELS, compactTokens, finishedToday, localDay, moveStatusItem, statusBarSettings, type StatusBarSettings, type StatusItem } from "../shared/status-bar";
import { activityTokens } from "../shared/activity";
import { type ListeningPort, portAddress, portsList, portsStop } from "../shared/listening-ports";
import { statusBarUsage } from "../shared/status-bar-usage";
import { Button, Icon, PopoverHost, Select, useTokens } from "./ui/kit";
import { applyStyleSheet, isWindowVisible, mountStatusBar, type PaneEdges, useTooltip, watchPageVisibility, watchSidebarEdge } from "./web";
import { openSettingsPage, provideSettingsPage } from "./settings-navigation";
import { scaledFont } from "../shared/design/tokens";

// Paseo's sidebar colour. Plugin themes carry no sidebar colour, but on web Paseo publishes it as a CSS variable that
// react-native-web passes through; elsewhere the page colour stands in.
export function barBackground(colors: PluginSurfaceProps["theme"]["colors"]): string {
  return Platform.OS === "web" ? `var(--colors-surface-sidebar, ${colors.surface0})` : colors.surface0;
}

// The line along the sidebar's edge: Paseo's border colour, or on web the hairline Morphise's window restyle gives that edge
// (it mixes the border toward the sidebar colour), so the bar's top edge is the same line as the sidebar's.
export function barBorder(colors: PluginSurfaceProps["theme"]["colors"]): string {
  return Platform.OS === "web" ? `var(--cp-w-hair, var(--colors-border, ${colors.border}))` : colors.border;
}
// Space above and below the bar's items, inside its edge.
export const STATUS_BAR_PAD = 2;
// A status popover is drawn as Paseo draws its menus and tooltips (menu-overlay.tsx, tooltip.tsx): its popover colour, a 1px
// `borderAccent` edge and its medium shadow. The edge is a faint step above the page colour, so it shows only on that fill;
// on a lighter raised fill it disappears. Plugin themes carry neither colour, but on web Paseo publishes both as CSS variables.
export function popoverFill(colors: PluginSurfaceProps["theme"]["colors"]): string {
  return Platform.OS === "web" ? `var(--colors-popover, ${colors.surface1})` : colors.surface1;
}
export function popoverEdge(colors: PluginSurfaceProps["theme"]["colors"]): string {
  return Platform.OS === "web" ? `var(--colors-border-accent, ${colors.border})` : colors.border;
}
// The pane's bottom-left corner, where the sidebar's edge turns into the bar's top line.
export const BAR_RADIUS = 8;
// The chat pane's own colour, inside the rounded corner.
export function paneBackground(colors: PluginSurfaceProps["theme"]["colors"]): string {
  return Platform.OS === "web" ? `var(--colors-surface0, ${colors.surface0})` : colors.surface0;
}

type Reading = { id: StatusItem; text: string; detail: string; unavailable?: boolean };
// Where a popover opens from: the pressed item's box in window coordinates (web only; elsewhere popovers sit at the bar's right).
type Anchor = { left: number; right: number; top: number };
const anchorOf = (event: unknown): Anchor | null => {
  const target = (event as { currentTarget?: { getBoundingClientRect?: () => { left: number; right: number; top: number } } } | null)?.currentTarget;
  const box = typeof target?.getBoundingClientRect === "function" ? target.getBoundingClientRect() : null;
  return box ? { left: box.left, right: box.right, top: box.top } : null;
};
const POPOVER_WIDTH = 320;
// A popover sits just above the item that opened it, its left edge on the item's (right edge for items on the bar's right half),
// kept 8px inside the window.
const popoverPlace = (anchor: Anchor | null, width: number, height: number, barHeight: number, wide = false) => {
  const w = Math.min(width - 16, wide ? 400 : POPOVER_WIDTH);
  if (!anchor) return { width: w, right: 8, bottom: barHeight + 6 };
  const start = anchor.left + anchor.right > width ? anchor.right - w : anchor.left;
  return { width: w, left: Math.max(8, Math.min(width - w - 8, start)), bottom: Math.max(barHeight, height - anchor.top) + 6 };
};
const icons: Record<StatusItem, string> = { usage: "ChartNoAxesCombined", running: "Activity", waiting: "CircleHelp", ports: "EthernetPort", connection: "Radio", memory: "MemoryStick", cliUpdates: "Download", doneToday: "CircleCheck", tokensToday: "Coins" };

function StatusButton({ reading, values, theme, onPress }: { reading: Reading; values: StatusBarSettings; theme: PluginSurfaceProps["theme"]; onPress(anchor: Anchor | null): void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const count = /^(\d+) (.+)$/.exec(reading.text);
  const quiet = reading.unavailable || count?.[1] === "0";
  const labelColor = theme.colors.foregroundMuted;
  const valueColor = values.muted || quiet ? labelColor : theme.colors.foreground;
  // Paseo's own chrome text: its small size, following the Appearance text size, and a medium-weight figure.
  const textSize = scaledFont(theme, "sm", values.textSize);
  const tip = useTooltip(`${STATUS_LABELS[reading.id]}: ${reading.text}. ${reading.detail}`, theme.colors, true);
  return <Pressable ref={tip} accessibilityRole="button" accessibilityLabel={`${STATUS_LABELS[reading.id]}: ${reading.text}. ${reading.detail}`} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onPress={(event) => onPress(anchorOf(event))} style={{ minWidth: 24, maxWidth: 440, flexShrink: 1, height: values.height, paddingHorizontal: 6, borderRadius: 6, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: hovered || focused ? theme.colors.surface1 : "transparent" }}>
    {values.display !== "labels" ? reading.id === "connection" ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: reading.text.endsWith(": online") ? theme.colors.statusSuccess : reading.text.endsWith(": connecting") ? theme.colors.statusWarning : theme.colors.statusDanger }} /> : <Icon name={icons[reading.id]} size={values.iconSize} color={hovered || focused ? theme.colors.foreground : labelColor} /> : null}
    {values.display !== "icons" ? <Text numberOfLines={1} style={{ flexShrink: 1, minWidth: 0, fontSize: textSize, color: hovered || focused ? theme.colors.foreground : labelColor }}>{count ? <><Text style={{ color: valueColor, fontWeight: "500", fontVariant: ["tabular-nums"] }}>{count[1]}</Text>{` ${count[2]}`}</> : reading.id === "connection" && reading.text.endsWith(": online") ? reading.text.slice(0, -8) : reading.text}</Text> : null}
  </Pressable>;
}

// The Ports popover: one row per port an agent started (port, process, workspace and command) with a stop button on hover,
// as Orca's status bar lists a workspace's ports.
function PortsList({ rows, error, stopping, onStop, theme, textSize }: { rows: ListeningPort[]; error?: string; stopping: { key: string; error?: string } | null; onStop(row: ListeningPort): void; theme: PluginSurfaceProps["theme"]; textSize: StatusBarSettings["textSize"] }) {
  const size = scaledFont(theme, "sm", textSize);
  return <View style={{ gap: 2 }}>
    <Text style={{ color: theme.colors.foreground, fontSize: size, fontWeight: "600", marginBottom: 4 }}>Agent ports <Text style={{ fontWeight: "400", color: theme.colors.foregroundMuted }}>{rows.length}</Text></Text>
    {error ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: size }}>{error}</Text> : rows.length === 0 ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: size }}>No agent has a port open.</Text> : null}
    {rows.map((row) => <PortRow key={`${row.port}:${row.pid}`} row={row} busy={stopping?.key === `${row.port}:${row.pid}` && !stopping.error} failure={stopping?.key === `${row.port}:${row.pid}` ? stopping.error : undefined} onStop={() => onStop(row)} theme={theme} size={size} />)}
  </View>;
}

function PortRow({ row, busy, failure, onStop, theme, size }: { row: ListeningPort; busy: boolean; failure?: string; onStop(): void; theme: PluginSurfaceProps["theme"]; size: number }) {
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityLabel={`Port ${row.port}, ${row.name}, process ${row.pid}`} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 6, backgroundColor: hovered ? theme.colors.surface2 : "transparent" }}>
    <Text selectable style={{ width: 48, color: theme.colors.foreground, fontSize: size, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{row.port}</Text>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: size }}>{row.name} <Text style={{ color: theme.colors.foregroundMuted }}>{row.pid}</Text></Text>
      <Text numberOfLines={1} selectable style={{ color: failure ? theme.colors.statusDanger : theme.colors.foregroundMuted, fontSize: size - 1 }}>{failure ?? (row.workspace ? `${row.workspace} · ${row.command ?? portAddress(row)}` : row.command ?? portAddress(row))}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Stop ${row.name} on port ${row.port}`} disabled={busy} onPress={onStop} style={{ width: 22, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center", opacity: hovered || busy ? 1 : 0 }}><Icon name="CircleStop" size={14} color={busy ? theme.colors.foregroundMuted : theme.colors.statusDanger} /></Pressable>
  </Pressable>;
}

function ActiveStatusBar({ client, values, theme, host, layout }: PluginSidebarItemProps & { client: PluginClientContext; values: StatusBarSettings }) {
  const t = useTokens(theme, layout.compact);
  const hosts = useHosts(), status = hosts.find((value) => value.serverId === host.id)?.status ?? "offline";
  const online = status === "online";
  const running = useAgents({ where: (agent) => agent.hostId === host.id && agent.parentAgentId === null && (agent.status === "running" || agent.status === "initializing") });
  const waiting = useAgents({ where: (agent) => agent.hostId === host.id && agent.parentAgentId === null && (agent.requiresAttention && agent.attentionReason !== "finished") });
  const [tokens, setTokens] = useState<{ host: string; day: number; tokens?: number; indexing?: { done: number; total: number; errors: number }; error?: string } | null>(null);
  const [usage, setUsage] = useState<{ host: string; report?: unknown; error?: string; at: number } | null>(null);
  const [clock, setClock] = useState(Date.now());
  // Workspaces Paseo still lists (archived ones leave the app's list) that finished today; `clock` moves past midnight.
  const finished = useWorkspaces({ where: (workspace) => workspace.ref.hostId === host.id && !workspace.background && finishedToday(workspace, clock) });
  const [detail, setDetail] = useState<Reading | null>(null), [more, setMore] = useState(false), [anchor, setAnchor] = useState<Anchor | null>(null);
  const [adapter, setAdapter] = useState<"pending" | "global" | "footer">("pending");
  const root = useRef<View>(null);
  // The edge runs along the chat and composer side only: it starts where the docked sidebar ends, and its corner rounds there.
  const [edges, setEdges] = useState<PaneEdges>({ left: 0, right: 0 });
  useEffect(() => watchSidebarEdge(setEdges), []);
  const { width, height: windowHeight } = useWindowDimensions();
  useEffect(() => { setDetail(null); setMore(false); }, [host.id]);
  const wantsUsage = values.items.some((item) => item.id === "usage" && item.visible);
  useEffect(() => {
    const stop = mountStatusBar(root.current, values.height + STATUS_BAR_PAD * 2);
    setAdapter(stop ? "global" : "footer");
    return () => stop?.();
  }, [values.height, width < 900]);
  useEffect(() => {
    if (!online || !wantsUsage) return;
    let alive = true, pending = false, timer: ReturnType<typeof setInterval> | undefined, timeout: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      if (!isWindowVisible() || pending) return;
      pending = true;
      try {
        const providers = client.paseo.providers as { listUsage?: () => Promise<unknown> };
        if (!providers.listUsage) throw new Error("This host does not expose provider usage.");
        const report = await Promise.race([providers.listUsage(), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("Provider usage timed out after 5 seconds.")), 5000); })]);
        if (alive) setUsage({ host: host.id, report, at: Date.now() });
      } catch (error) { if (alive) setUsage({ host: host.id, error: error instanceof Error ? error.message : String(error), at: Date.now() }); }
      finally { clearTimeout(timeout); pending = false; if (alive) setClock(Date.now()); }
    };
    const visibility = () => { clearInterval(timer); if (isWindowVisible()) { void refresh(); timer = setInterval(() => { setClock(Date.now()); void refresh(); }, values.refreshSeconds * 1000); } };
    visibility(); const stop = watchPageVisibility(visibility);
    return () => { alive = false; clearInterval(timer); clearTimeout(timeout); stop(); };
  }, [client, host.id, online, wantsUsage, values.refreshSeconds]);
  const wantsPorts = values.items.some((item) => item.id === "ports" && item.visible);
  const [ports, setPorts] = useState<{ host: string; list: ListeningPort[]; error?: string } | null>(null);
  const [stopping, setStopping] = useState<{ key: string; error?: string } | null>(null);
  const refreshPorts = async () => {
    try { const result = await client.rpc(portsList, {}); setPorts({ host: host.id, list: result.ports, error: result.error }); }
    catch (error) { setPorts({ host: host.id, list: [], error: error instanceof Error ? error.message : String(error) }); }
  };
  useEffect(() => {
    if (!online || !wantsPorts) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const visibility = () => { clearInterval(timer); if (isWindowVisible()) { void refreshPorts(); timer = setInterval(() => void refreshPorts(), values.refreshSeconds * 1000); } };
    visibility(); const stop = watchPageVisibility(visibility);
    return () => { clearInterval(timer); stop(); };
  }, [client, host.id, online, wantsPorts, values.refreshSeconds]);
  const stopPort = async (row: ListeningPort) => {
    const key = `${row.port}:${row.pid}`;
    setStopping({ key });
    try {
      const result = await client.rpc(portsStop, { pid: row.pid, port: row.port });
      setStopping(result.ok ? null : { key, error: result.reason });
    } catch (error) { setStopping({ key, error: error instanceof Error ? error.message : String(error) }); }
    await refreshPorts();
  };
  const portRows = ports?.host === host.id ? ports.list : [];
  const wantsTokens = values.items.some((item) => item.id === "tokensToday" && item.visible);
  const wantsDone = values.items.some((item) => item.id === "doneToday" && item.visible);
  // Today's counts start again at local midnight, so the clock moves on its own while they show.
  useEffect(() => {
    if (!wantsDone && !wantsTokens) return;
    const timer = setInterval(() => setClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [wantsDone, wantsTokens]);
  useEffect(() => {
    if (!online || !wantsTokens) return;
    let alive = true, pending = false, timer: ReturnType<typeof setInterval> | undefined;
    const refresh = async () => {
      if (!isWindowVisible() || pending) return;
      pending = true;
      const day = localDay(Date.now());
      try {
        const result = await client.rpc(activityTokens, day);
        if (alive) setTokens({ host: host.id, day: day.from, ...result });
      } catch (error) { if (alive) setTokens({ host: host.id, day: day.from, error: error instanceof Error ? error.message : String(error) }); }
      finally { pending = false; }
    };
    const visibility = () => { clearInterval(timer); if (isWindowVisible()) { void refresh(); timer = setInterval(() => void refresh(), values.refreshSeconds * 1000); } };
    visibility(); const stop = watchPageVisibility(visibility);
    return () => { alive = false; clearInterval(timer); stop(); };
  }, [client, host.id, online, wantsTokens, values.refreshSeconds]);
  const source = `${host.label} (${host.id}). Current host only.`;
  const today = tokens?.host === host.id && tokens.day === localDay(clock).from ? tokens : null;
  const fresh = usage?.host === host.id ? usage : null;
  const quota = statusBarUsage(fresh?.report, clock, values.precision);
  const readings: Reading[] = [
    { id: "usage", text: online && quota.text ? quota.text : "Usage unavailable", unavailable: !online || !quota.text, detail: `${source} ${!online ? "Host is offline." : fresh?.error ?? quota.detail} ${fresh ? `Last request ${new Date(fresh.at).toLocaleTimeString()}.` : "Waiting for the first report."}` },
    { id: "running", text: online ? `${running.length} running` : "Running unavailable", unavailable: !online, detail: `${source} Top-level running or initialising agents; sub-agents excluded. Live app snapshots.` },
    { id: "waiting", text: online ? `${waiting.length} waiting` : "Waiting unavailable", unavailable: !online, detail: `${source} Top-level agents requiring attention, excluding finished turns. Live app snapshots.` },
    { id: "ports", text: online && ports?.host === host.id && !ports.error ? `${portRows.length} ${portRows.length === 1 ? "port" : "ports"}` : "Ports unavailable", unavailable: !online || ports?.host !== host.id || !!ports.error, detail: ports?.error ?? `${host.label}: TCP ports opened by processes agents started, or running in a workspace folder.` },
    { id: "connection", text: `${host.label}: ${status}`, detail: `${source} App-reported host connection state.` },
    { id: "memory", text: "Memory unavailable", unavailable: true, detail: "No supported application-wide memory source. Plugin-process memory is not application memory." },
    { id: "cliUpdates", text: "CLI updates unavailable", unavailable: true, detail: "No supported provider CLI update inventory. Morphise plugin updates are a different measurement." },
    { id: "doneToday", text: online ? `${finished.length} done today` : "Done today unavailable", unavailable: !online, detail: `${source} Workspaces that finished since local midnight after a prompt sent today (Paseo's finished or seen state), background ones excluded. Live app snapshots; an archived workspace leaves the count.` },
    { id: "tokensToday", text: online && today?.tokens !== undefined ? `${compactTokens(today.tokens)} today` : "Tokens unavailable", unavailable: !online || today?.tokens === undefined, detail: `${source} Input (cache included) and output tokens since local midnight, from the Claude Code and Codex logs on the daemon's computer (the Activity index). ${today?.error ?? (today?.indexing ? `${today.indexing.done} of ${today.indexing.total} chat logs read${today.indexing.errors ? `, ${today.indexing.errors} unreadable` : ""}.` : "Waiting for the first count.")}` },
  ];
  const visible = values.items.filter((item) => item.visible).map((item) => ({ item, reading: readings.find((reading) => reading.id === item.id)! })).filter(({ reading }) => values.unavailable === "show" || !reading.unavailable);
  const narrow = width < 900 || adapter === "footer";
  const shown = visible.slice(0, narrow ? width < 540 ? 1 : 3 : Math.max(1, Math.floor((width - 48) / (values.display === "icons" ? 48 : 170))));
  const hidden = visible.filter((entry) => !shown.includes(entry));
  const ownsUsage = adapter === "global" && shown.some(({ reading }) => reading.id === "usage" && !reading.unavailable);
  useEffect(() => ownsUsage ? applyStyleSheet('[data-testid="sidebar-usage"], [data-testid="sidebar-usage-icon"] { display: none !important; }') : undefined, [ownsUsage]);
  const close = () => { setDetail(null); setMore(false); };
  const press = (entry: typeof visible[number], from: Anchor | null) => { if (entry.item.action === "settings") openSettingsPage(client, "status-bar"); else if (entry.item.action === "details") { setDetail(entry.reading); setMore(false); if (from) setAnchor(from); if (entry.item.id === "ports") { setStopping(null); void refreshPorts(); } } };
  return <View ref={root} testID="morphise-status-bar" style={{ minHeight: values.height + STATUS_BAR_PAD * 2, paddingVertical: STATUS_BAR_PAD, backgroundColor: barBackground(theme.colors), position: "relative", paddingHorizontal: values.padding, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: values.gap }}>
    {values.border && adapter === "global" ? <PaneEdge left={edges.left} right={edges.right} colors={theme.colors} /> : null}
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: values.gap }}>
      {(["left", "centre", "right"] as const).map((group) => <View key={group} testID={`status-region-${group}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: group === "right" ? "flex-end" : group === "centre" ? "center" : "flex-start", gap: values.gap, minWidth: 0, flexShrink: 1, ...(group === "left" ? { marginRight: "auto" as const } : {}), ...(group === "centre" ? { flex: 1 } : {}) }}>{shown.filter(({ item }) => item.group === group).map((entry, index) => <View key={entry.item.id} style={{ flexDirection: "row", alignItems: "center", gap: values.gap, minWidth: 0, flexShrink: 1 }}>{index && values.separator !== "none" ? <View style={{ width: values.separator === "dot" ? 2 : 1, height: values.separator === "dot" ? 2 : 10, borderRadius: values.separator === "dot" ? 1 : 0, opacity: 0.6, backgroundColor: theme.colors.border }} /> : null}<StatusButton reading={entry.reading} values={values} theme={theme} onPress={(from) => press(entry, from)} /></View>)}</View>)}
    </View>
    {hidden.length ? <Pressable accessibilityRole="button" accessibilityLabel={`Show ${hidden.length} more status items`} onPress={(event) => { setMore(!more); setDetail(null); setAnchor(anchorOf(event)); }} style={{ minWidth: 24, height: values.height, alignItems: "center", justifyContent: "center" }}><Icon name="Ellipsis" size={values.iconSize} color={theme.colors.foregroundMuted} /></Pressable> : null}
    {detail || more ? <Modal transparent animationType="none" onRequestClose={close}><Pressable accessibilityRole="button" accessibilityLabel="Dismiss status details" onPress={close} style={{ flex: 1 }} /><View testID="morphise-status-popover" accessibilityRole="summary" style={{ position: "absolute", ...popoverPlace(anchor, width, windowHeight, values.height + STATUS_BAR_PAD * 2, detail?.id === "ports"), maxHeight: 320, paddingVertical: 10, paddingLeft: 12, paddingRight: 32, gap: 4, backgroundColor: popoverFill(theme.colors), borderWidth: 1, borderColor: popoverEdge(theme.colors), borderRadius: 8, shadowColor: "rgba(0, 0, 0, 0.20)", shadowOffset: { width: 0, height: 4 }, shadowRadius: 8 }}>
      <ScrollView contentContainerStyle={{ gap: 4 }}>{detail?.id === "ports" ? <PortsList rows={portRows} error={ports?.error} stopping={stopping} onStop={(row) => void stopPort(row)} theme={theme} textSize={values.textSize} /> : detail ? <><Text style={{ color: theme.colors.foreground, fontSize: scaledFont(theme, "sm", values.textSize), fontWeight: "600" }}>{STATUS_LABELS[detail.id]} <Text style={{ fontWeight: "400", color: theme.colors.foregroundMuted }}>{detail.text}</Text></Text><Text selectable style={{ color: theme.colors.foregroundMuted, fontSize: scaledFont(theme, "sm", values.textSize), lineHeight: Math.round(scaledFont(theme, "sm", values.textSize) * 1.45) }}>{detail.detail}</Text></> : hidden.map((entry) => <StatusButton key={entry.item.id} reading={entry.reading} values={{ ...values, display: "both" }} theme={theme} onPress={(from) => press(entry, from ?? anchor)} />)}</ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close status details" onPress={close} style={{ position: "absolute", top: 6, right: 6, width: 22, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center" }}><Icon name="X" size={14} color={theme.colors.foregroundMuted} /></Pressable>
    </View></Modal> : null}
  </View>;
}

// Paseo draws a sidebar footer item only while the user keeps it on in Settings > Sidebar > Footer, and new footer items start
// off there. The status bar has its own on switch, so it must not also depend on that list: Morphise's sidebar view mounts it
// itself (StatusBarHost), and the footer item draws it only while no sidebar view of Morphise's is showing.
let viewHosts = 0;
const viewListeners = new Set<() => void>();
const viewHosting = () => viewHosts > 0;
const subscribeViewHosts = (listener: () => void) => { viewListeners.add(listener); return () => { viewListeners.delete(listener); }; };
const changeViewHosts = (by: 1 | -1) => { viewHosts += by; for (const listener of viewListeners) listener(); };
let statusClient: PluginClientContext | null = null;

// The chat and composer pane's bottom edge, drawn along the bar's top, between the side panels: each docked panel's edge line
// (the left sidebar's right edge, the Explorer panel's left edge) comes down to the bar and turns into it through a rounded
// corner, as the pane's bottom corners, and the line runs between them. Nothing is drawn under a panel. A corner sits just
// above the bar: a square in the bar's colour hides the last stretch of the panel's straight line, and a pane-coloured quarter
// with the two edges and the radius draws the curve. A side with no panel (0) runs the line to the window's edge, no corner.
function PaneEdge({ left, right, colors }: { left: number; right: number; colors: PluginSurfaceProps["theme"]["colors"] }) {
  const line = barBorder(colors);
  const size = BAR_RADIUS + 1;
  const corner = (side: "left" | "right", at: number) => {
    const place = side === "left" ? { left: at - 1 } : { left: at - BAR_RADIUS };
    return <>
      <View pointerEvents="none" style={{ position: "absolute", ...place, top: -BAR_RADIUS, width: size, height: size, backgroundColor: barBackground(colors) }} />
      <View testID={`morphise-status-bar-corner${side === "right" ? "-right" : ""}`} pointerEvents="none" style={{ position: "absolute", ...place, top: -BAR_RADIUS, width: size, height: size, backgroundColor: paneBackground(colors), borderBottomWidth: 1, borderColor: line, ...(side === "left" ? { borderLeftWidth: 1, borderBottomLeftRadius: BAR_RADIUS } : { borderRightWidth: 1, borderBottomRightRadius: BAR_RADIUS }) }} />
    </>;
  };
  const from = left > 0 ? left - 1 + BAR_RADIUS : 0;
  return <>
    {left > 0 ? corner("left", left) : null}
    {right > 0 ? corner("right", right) : null}
    <View testID="morphise-status-bar-edge" pointerEvents="none" style={{ position: "absolute", top: 0, left: from, ...(right > 0 ? { width: Math.max(0, right - BAR_RADIUS - from) } : { right: 0 }), height: 1, backgroundColor: line }} />
  </>;
}

export function StatusBarItem(props: PluginSidebarItemProps & { client: PluginClientContext }) {
  const stored = useSettings(statusBarSettings);
  const hostedByView = useSyncExternalStore(subscribeViewHosts, viewHosting, () => false);
  return stored.status === "ready" && stored.values.enabled && !hostedByView ? <ActiveStatusBar {...props} values={stored.values} /> : null;
}

/** The status bar inside Morphise's sidebar view, so it shows whatever Settings > Sidebar > Footer holds. */
export function StatusBarHost({ theme, layout }: Pick<PluginSidebarItemProps, "theme" | "layout">) {
  const stored = useSettings(statusBarSettings);
  const hosts = useHosts();
  // Draws only after the footer copy has stood down, so this copy, not that one, takes the window-wide place.
  const [claimed, setClaimed] = useState(false);
  useEffect(() => { changeViewHosts(1); setClaimed(true); return () => changeViewHosts(-1); }, []);
  const host = hosts.find((value) => value.status === "online") ?? hosts[0];
  if (!claimed || !statusClient || !host || stored.status !== "ready" || !stored.values.enabled) return null;
  return <ActiveStatusBar client={statusClient} values={stored.values} theme={theme} layout={layout} host={{ id: host.serverId, label: host.label }} currentScreen={null} openScreen={() => {}} openPopover={() => {}} />;
}

export function StatusBarSettingsScreen(props: PluginSurfaceProps & { client: PluginClientContext }) {
  return <PopoverHost><StatusBarPreferences {...props} /></PopoverHost>;
}

function StatusBarPreferences({ client, theme, layout }: PluginSurfaceProps & { client: PluginClientContext }) {
  const stored = useSettings(statusBarSettings), t = useTokens(theme, layout.compact);
  const values = stored.status === "ready" ? stored.values : STATUS_DEFAULTS;
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const save = async (patch: Partial<StatusBarSettings>) => { if (stored.status !== "ready" || pending.current) return; pending.current = true; setBusy(true); setError(null); try { if (!await stored.save({ ...stored.values, ...patch }, stored.revision)) setError("Could not save status bar preferences. Reload settings and try again."); } finally { pending.current = false; setBusy(false); } };
  const disabled = busy || stored.status !== "ready" || stored.saving;
  const choose = <K extends keyof StatusBarSettings>(key: K, label: string, options: { value: string; label: string }[], parse: (value: string) => StatusBarSettings[K]) => <View style={{ gap: 6 }}><Text style={t.text.label}>{label}</Text><Select t={t} label={label} value={String(values[key])} options={options} onChange={(value) => { if (!disabled) void save({ [key]: parse(value) }); }} /></View>;
  const numbers = (values: number[]) => values.map((value) => ({ value: String(value), label: String(value) }));
  const words = (values: string[]) => values.map((value) => ({ value, label: value }));
  return <View style={{ width: "100%", gap: 16 }}><Text style={t.text.meta}>This device only. A thin bar along the bottom on desktop and web; a sidebar footer elsewhere.</Text><Button t={t} label={values.enabled ? "Status bar: on" : "Status bar: off"} disabled={disabled} onPress={() => void save({ enabled: !values.enabled })} />
    <View accessibilityLabel="Status bar appearance preview" style={{ borderWidth: values.border ? 1 : 0, borderColor: t.c.border, backgroundColor: barBackground(t.c), paddingHorizontal: values.padding, minHeight: values.height, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: values.gap }}>{values.items.filter((item) => item.visible).map((item) => <View key={item.id} style={{ flexDirection: "row", gap: 4, alignItems: "center", paddingVertical: 4 }}>{values.display !== "labels" ? <Icon name={item.id === "connection" ? "Wifi" : "Activity"} size={values.iconSize} color={values.muted ? t.c.foregroundMuted : t.c.foreground} /> : null}{values.display !== "icons" ? <Text style={{ color: values.muted ? t.c.foregroundMuted : t.c.foreground, fontSize: values.textSize }}>{STATUS_LABELS[item.id]}{item.id === "usage" ? ` ${values.precision ? "42.5" : "43"}%` : ""}</Text> : null}{values.separator === "none" ? null : <Text style={{ color: t.c.foregroundMuted }}>{values.separator === "line" ? "|" : "·"}</Text>}</View>)}</View>
    {stored.status !== "ready" ? <Text accessibilityRole="alert" style={t.text.danger}>{stored.status === "loading" ? "Loading status bar preferences…" : "Status bar preferences could not be loaded. Stored values have not been overwritten."}</Text> : null}
    {error || stored.saveError ? <Text accessibilityRole="alert" style={t.text.danger}>{error ?? String(stored.saveError)}</Text> : null}
    <Text style={t.text.heading}>Appearance</Text><View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 14 }}>
    {choose("height", "Height (px)", numbers([24, 28, 32]), (value) => Number(value) as StatusBarSettings["height"])}
    {choose("textSize", "Text size (px)", numbers([11, 12, 13]), (value) => Number(value) as StatusBarSettings["textSize"])}
    {choose("iconSize", "Icon size (px)", numbers([12, 14, 16]), (value) => Number(value) as StatusBarSettings["iconSize"])}
    {choose("gap", "Item spacing (px)", numbers([4, 8, 12, 16]), (value) => Number(value) as StatusBarSettings["gap"])}
    {choose("padding", "Edge padding (px)", numbers([4, 8, 12, 16]), (value) => Number(value) as StatusBarSettings["padding"])}
    {choose("display", "Item display", words(["both", "icons", "labels"]), (value) => value as StatusBarSettings["display"])}
    {choose("separator", "Separators", words(["none", "line", "dot"]), (value) => value as StatusBarSettings["separator"])}
    {choose("precision", "Percentage decimal places", numbers([0, 1]), (value) => Number(value) as 0 | 1)}
    {choose("refreshSeconds", "Usage refresh interval (seconds)", numbers([30, 60, 300]), (value) => Number(value) as StatusBarSettings["refreshSeconds"])}
    {choose("unavailable", "Unavailable readings", words(["show", "hide"]), (value) => value as "show" | "hide")}
    </View><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Button t={t} disabled={disabled} label={`Top border: ${values.border ? "on" : "off"}`} onPress={() => void save({ border: !values.border })} /><Button t={t} disabled={disabled} label={`Muted text: ${values.muted ? "on" : "off"}`} onPress={() => void save({ muted: !values.muted })} /></View>
    <Text style={t.text.heading}>Items and order</Text><Text style={t.text.meta}>Order applies within each group. Narrow windows put lower-priority items under More. Memory and CLI update counts have no supported data source and are off by default.</Text>
    {values.items.map((item, index) => <View key={item.id} style={{ gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.c.border }}><Text style={t.text.body}>{STATUS_LABELS[item.id]}</Text><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Button t={t} size="sm" disabled={disabled} label={`${item.visible ? "Hide" : "Show"} ${STATUS_LABELS[item.id]}`} onPress={() => void save({ items: values.items.map((value) => value.id === item.id ? { ...value, visible: !value.visible } : value) })} /><Button t={t} size="sm" disabled={disabled || index === 0} label={`Move ${STATUS_LABELS[item.id]} up`} onPress={() => void save({ items: moveStatusItem(values.items, item.id, -1) })} /><Button t={t} size="sm" disabled={disabled || index === values.items.length - 1} label={`Move ${STATUS_LABELS[item.id]} down`} onPress={() => void save({ items: moveStatusItem(values.items, item.id, 1) })} /></View><Select t={t} label={`${STATUS_LABELS[item.id]} group`} value={item.group} options={words(["left", "centre", "right"])} onChange={(group) => { if (!disabled) void save({ items: values.items.map((value) => value.id === item.id ? { ...value, group: group as typeof item.group } : value) }); }} /><Select t={t} label={`${STATUS_LABELS[item.id]} click action`} value={item.action} options={words(["details", "settings", "none"])} onChange={(action) => { if (!disabled) void save({ items: values.items.map((value) => value.id === item.id ? { ...value, action: action as typeof item.action } : value) }); }} /></View>)}
    <Button t={t} variant="ghost" disabled={disabled} label="Reset status bar preferences" onPress={() => void save(STATUS_DEFAULTS)} />
  </View>;
}

export function registerStatusBar(client: PluginClientContext) {
  statusClient = client;
  const settings = provideSettingsPage("status-bar", (props) => <StatusBarSettingsScreen {...props} client={client} />);
  const footer = client.addSidebarFooterItem({ id: "status-bar", title: "Status bar", Component: (props) => <StatusBarItem {...props} client={client} /> });
  return () => { footer(); settings(); if (statusClient === client) statusClient = null; };
}
