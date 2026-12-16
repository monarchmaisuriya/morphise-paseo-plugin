import type { PluginClientContext, PluginSidebarItemProps, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useHosts, useSettings, useWorkspace, type WorkspaceRef } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { STATUS_LABELS, STATUS_LOOK, branchText, changesText, compactTokens, localDay, pullRequestReading, statusBarSettings, type StatusBarSettings, type StatusItem } from "../shared/status-bar";
import { activityTokens } from "../shared/activity";
import { type ListeningPort, portAddress, portsList, portsStop } from "../shared/listening-ports";
import { AWAKE_DETAILS, AWAKE_LABELS, awakeSet, awakeState, type AwakeMode, type AwakeState } from "../shared/keep-awake";
import { statusBarUsage } from "../shared/status-bar-usage";
import { Button, Icon, PopoverHost, useTokens } from "./ui/kit";
import { applyStyleSheet, isWindowVisible, mountStatusBar, useTooltip, watchPageVisibility } from "./web";
import { openSettingsPage, provideSettingsPage } from "./settings-navigation";
import { readShownWorkspace, watchShownWorkspace } from "./shown-workspace";
import { useHostWorkspaces } from "./host-workspaces";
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

// `active`: something is switched on (Keep awake), drawn in the accent colour.
type Reading = { id: StatusItem; text: string; detail: string; unavailable?: boolean; icon?: string; active?: boolean };
// No workspace on screen: a reference that resolves to nothing, shaped as Paseo's (plugin client refs.ts).
const NO_WORKSPACE = Object.freeze({ kind: "workspace", key: "[\"\",\"\"]", hostId: "", id: "" }) as WorkspaceRef;
// Paseo's focus mode (hide both side panels) has no plugin call; its keyboard shortcut is the way in, as Paseo binds it
// (core-actions bindings.ts: Cmd+Shift+F on a Mac, Ctrl+Shift+F elsewhere). Paseo's keyboard listener reads the window's
// keydown events, so the bar sends that same key.
function toggleFocusMode() {
  const page = globalThis as unknown as { window?: { dispatchEvent(event: unknown): boolean }; navigator?: { platform?: string; userAgent?: string }; KeyboardEvent?: new (type: string, init: object) => unknown };
  if (Platform.OS !== "web" || !page.window || !page.KeyboardEvent) return;
  const mac = /Mac/i.test(page.navigator?.platform || page.navigator?.userAgent || "");
  page.window.dispatchEvent(new page.KeyboardEvent("keydown", { key: "F", code: "KeyF", shiftKey: true, metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true }));
}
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
const PR_ICONS = { open: "GitPullRequest", draft: "GitPullRequestDraft", merged: "GitMerge", closed: "GitPullRequestClosed" } as const;
const icons: Record<StatusItem, string> = { usage: "ChartNoAxesCombined", focus: "Focus", awake: "Coffee", branch: "GitBranch", pullRequest: "GitPullRequest", ports: "EthernetPort", connection: "Radio", memory: "MemoryStick", cliUpdates: "Download", changes: "FileDiff", tokensToday: "Coins" };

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
    {values.display !== "labels" ? reading.id === "connection" ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: reading.text.endsWith(": online") ? theme.colors.statusSuccess : reading.text.endsWith(": connecting") ? theme.colors.statusWarning : theme.colors.statusDanger }} /> : <Icon name={reading.icon ?? icons[reading.id]} size={values.iconSize} color={reading.active ? theme.colors.accent : hovered || focused ? theme.colors.foreground : labelColor} /> : null}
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

// The Keep awake popover: Caffeine and Cocaine as a choice, pressing the chosen one again lets the Mac sleep.
function AwakeChoices({ state, busy, onPick, theme, textSize }: { state: AwakeState | null; busy: AwakeMode | null; onPick(mode: AwakeMode): void; theme: PluginSurfaceProps["theme"]; textSize: number }) {
  const size = scaledFont(theme, "sm", textSize);
  const mode = state?.mode ?? "off";
  return <View style={{ gap: 2 }}>
    <Text style={{ color: theme.colors.foreground, fontSize: size, fontWeight: "600", marginBottom: 4 }}>Keep awake <Text style={{ fontWeight: "400", color: theme.colors.foregroundMuted }}>{mode === "off" ? "off" : AWAKE_LABELS[mode]}</Text></Text>
    {(["caffeine", "cocaine"] as const).map((choice) => {
      const on = mode === choice;
      return <AwakeOption key={choice} label={AWAKE_LABELS[choice]} detail={busy === choice ? (choice === "cocaine" ? "Waiting for your Mac password…" : "Turning on…") : AWAKE_DETAILS[choice]} icon={choice === "caffeine" ? "Coffee" : "Zap"} on={on} disabled={busy !== null} onPress={() => onPick(on ? "off" : choice)} theme={theme} size={size} />;
    })}
    {state?.note ? <Text accessibilityRole="alert" style={{ color: theme.colors.statusWarning, fontSize: size - 1, marginTop: 4 }}>{state.note}</Text> : null}
    <Text style={{ color: theme.colors.foregroundMuted, fontSize: size - 1, marginTop: 4 }}>{mode === "off" ? "Pick one. Press it again to let the Mac sleep." : "Press the one that's on to let the Mac sleep again."}</Text>
  </View>;
}

function AwakeOption({ label, detail, icon, on, disabled, onPress, theme, size }: { label: string; detail: string; icon: string; on: boolean; disabled: boolean; onPress(): void; theme: PluginSurfaceProps["theme"]; size: number }) {
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} aria-checked={on} accessibilityLabel={`${label}: ${detail}${on ? " On. Press to turn off." : ""}`} disabled={disabled} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onPress={onPress} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 6, backgroundColor: hovered || on ? theme.colors.surface2 : "transparent", opacity: disabled && !on ? 0.6 : 1 }}>
    <View style={{ paddingTop: 1 }}><Icon name={icon} size={14} color={on ? theme.colors.accent : theme.colors.foregroundMuted} /></View>
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <Text style={{ color: theme.colors.foreground, fontSize: size, fontWeight: on ? "600" : "500" }}>{label}</Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: size - 1 }}>{detail}</Text>
    </View>
    {on ? <View style={{ paddingTop: 1 }}><Icon name="Check" size={14} color={theme.colors.accent} /></View> : null}
  </Pressable>;
}

function ActiveStatusBar({ client, values, theme, host, layout }: PluginSidebarItemProps & { client: PluginClientContext; values: StatusBarSettings }) {
  const t = useTokens(theme, layout.compact);
  const hosts = useHosts(), status = hosts.find((value) => value.serverId === host.id)?.status ?? "offline";
  const online = status === "online";
  // The workspace on screen, as Morphise's sidebar view reports it (Paseo's reference, with its host): its branch and
  // uncommitted changes. A bare id would only resolve on surfaces Paseo gives a host, and the bar mounts outside one.
  const shownRef = useSyncExternalStore(watchShownWorkspace, readShownWorkspace, readShownWorkspace);
  const shownWorkspace = useWorkspace(shownRef ?? NO_WORKSPACE);
  const workspace = shownRef && shownWorkspace ? shownWorkspace : null;
  // Its commits to push and pull, and its pull request (the newest one its chats opened or linked, else the branch's).
  const { infoOf } = useHostWorkspaces(shownRef ? [shownRef.hostId] : []);
  const shownInfo = shownRef ? infoOf(shownRef) : null;
  const info = shownInfo && shownInfo !== "loading" ? shownInfo : null;
  const pr = workspace ? info?.pullRequest ?? null : null;
  const prReading = pr ? pullRequestReading(pr) : null;
  const [tokens, setTokens] = useState<{ host: string; day: number; tokens?: number; indexing?: { done: number; total: number; errors: number }; error?: string } | null>(null);
  const [usage, setUsage] = useState<{ host: string; report?: unknown; error?: string; at: number } | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [detail, setDetail] = useState<Reading | null>(null), [more, setMore] = useState(false), [anchor, setAnchor] = useState<Anchor | null>(null);
  const [adapter, setAdapter] = useState<"pending" | "global" | "footer">("pending");
  const root = useRef<View>(null);
  // The edge runs along the chat and composer side only: it starts where the docked sidebar ends, and its corner rounds there.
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
  // Keep awake: the daemon's state, read on start, when the window shows again and after each change (Cocaine can end by itself).
  const wantsAwake = values.items.some((item) => item.id === "awake" && item.visible);
  const [awake, setAwake] = useState<(AwakeState & { host: string }) | null>(null);
  const [awakeBusy, setAwakeBusy] = useState<AwakeMode | null>(null);
  const refreshAwake = async () => { try { setAwake({ host: host.id, ...(await client.rpc(awakeState, {})) }); } catch { setAwake(null); } };
  useEffect(() => {
    if (!online || !wantsAwake) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const visibility = () => { clearInterval(timer); if (isWindowVisible()) { void refreshAwake(); timer = setInterval(() => void refreshAwake(), values.refreshSeconds * 1000); } };
    visibility(); const stop = watchPageVisibility(visibility);
    return () => { clearInterval(timer); stop(); };
  }, [client, host.id, online, wantsAwake, values.refreshSeconds]);
  const pickAwake = async (mode: AwakeMode) => {
    setAwakeBusy(mode);
    try { setAwake({ host: host.id, ...(await client.rpc(awakeSet, { mode })) }); }
    catch (error) { setAwake((current) => current && { ...current, note: error instanceof Error ? error.message : String(error) }); }
    finally { setAwakeBusy(null); }
  };
  const awakeNow = awake?.host === host.id ? awake : null;
  const wantsTokens = values.items.some((item) => item.id === "tokensToday" && item.visible);
  // Today's count starts again at local midnight, so the clock moves on its own while it shows.
  useEffect(() => {
    if (!wantsTokens) return;
    const timer = setInterval(() => setClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [wantsTokens]);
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
    { id: "focus", text: "Focus mode", detail: "Hides the side panels so the chat fills the window, as Paseo's own focus mode (Cmd+Shift+F). Click again, or press the shortcut, to bring them back." },
    // Only on a Mac daemon; the label says what is on, so a glance at the bar tells whether the Mac will sleep.
    { id: "awake", text: awakeNow && awakeNow.mode !== "off" ? AWAKE_LABELS[awakeNow.mode] : "Keep awake", unavailable: !online || !awakeNow?.supported, icon: awakeNow?.mode === "cocaine" ? "Zap" : "Coffee", active: !!awakeNow && awakeNow.mode !== "off", detail: `${host.label}. ${awakeNow?.mode && awakeNow.mode !== "off" ? AWAKE_DETAILS[awakeNow.mode] : "Keeps this Mac awake: Caffeine while the lid is open, Cocaine even with the lid closed."}` },
    { id: "branch", text: workspace?.branch ? branchText(workspace.branch, info?.ahead ?? null, info?.behind ?? null) : "No branch", unavailable: !workspace?.branch, detail: workspace ? (workspace.branch ? `${workspace.title || workspace.name}: on branch ${workspace.branch}. ${info?.ahead === null || info?.ahead === undefined ? "No upstream to compare with." : `${info.ahead} commits to push, ${info.behind ?? 0} to pull.`}` : `${workspace.title || workspace.name} is not on a Git branch.`) : "Open a chat to see its branch." },
    { id: "pullRequest", text: prReading?.text ?? "No pull request", unavailable: !prReading, icon: pr ? PR_ICONS[pr.state] : undefined, detail: prReading ? `${prReading.detail} The newest pull request this workspace's chats opened or linked, else its branch's.` : "This workspace's chats have not opened or linked a pull request, and its branch has none." },
    { id: "ports", text: online && ports?.host === host.id && !ports.error ? `${portRows.length} ${portRows.length === 1 ? "port" : "ports"}` : "Ports unavailable", unavailable: !online || ports?.host !== host.id || !!ports.error, detail: ports?.error ?? `${host.label}: TCP ports opened by processes agents started, or running in a workspace folder.` },
    { id: "connection", text: `${host.label}: ${status}`, detail: `${source} App-reported host connection state.` },
    { id: "memory", text: "Memory unavailable", unavailable: true, detail: "No supported application-wide memory source. Plugin-process memory is not application memory." },
    { id: "cliUpdates", text: "CLI updates unavailable", unavailable: true, detail: "No supported provider CLI update inventory. Morphise plugin updates are a different measurement." },
    { id: "changes", text: changesText(workspace?.diffStat ?? null), unavailable: !workspace?.diffStat, detail: workspace ? (workspace.diffStat ? `${workspace.title || workspace.name}: ${workspace.diffStat.additions} lines added and ${workspace.diffStat.deletions} removed, not yet committed.` : `${workspace.title || workspace.name} has no uncommitted changes.`) : "Open a chat to see its uncommitted changes." },
    { id: "tokensToday", text: online && today?.tokens !== undefined ? `${compactTokens(today.tokens)} today` : "Tokens unavailable", unavailable: !online || today?.tokens === undefined, detail: `${source} Input (cache included) and output tokens since local midnight, from the Claude Code and Codex logs on the daemon's computer (the Activity index). ${today?.error ?? (today?.indexing ? `${today.indexing.done} of ${today.indexing.total} chat logs read${today.indexing.errors ? `, ${today.indexing.errors} unreadable` : ""}.` : "Waiting for the first count.")}` },
  ];
  const visible = values.items.filter((item) => item.visible).map((item) => ({ item, reading: readings.find((reading) => reading.id === item.id)! })).filter(({ reading }) => values.unavailable === "show" || !reading.unavailable);
  const narrow = width < 900 || adapter === "footer";
  const shown = visible.slice(0, narrow ? width < 540 ? 1 : 3 : Math.max(1, Math.floor((width - 48) / (values.display === "icons" ? 48 : 170))));
  const hidden = visible.filter((entry) => !shown.includes(entry));
  const ownsUsage = adapter === "global" && shown.some(({ reading }) => reading.id === "usage" && !reading.unavailable);
  useEffect(() => ownsUsage ? applyStyleSheet('[data-testid="sidebar-usage"], [data-testid="sidebar-usage-icon"] { display: none !important; }') : undefined, [ownsUsage]);
  const close = () => { setDetail(null); setMore(false); };
  const press = (entry: typeof visible[number], from: Anchor | null) => {
    if (entry.item.id === "focus") return void toggleFocusMode(); if (entry.item.action === "settings") openSettingsPage(client, "status-bar"); else if (entry.item.action === "details") { setDetail(entry.reading); setMore(false); if (from) setAnchor(from); if (entry.item.id === "ports") { setStopping(null); void refreshPorts(); } } };
  return <View ref={root} testID="morphise-status-bar" style={{ minHeight: values.height + STATUS_BAR_PAD * 2, paddingVertical: STATUS_BAR_PAD, backgroundColor: barBackground(theme.colors), position: "relative", paddingHorizontal: values.padding, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: values.gap }}>
    {values.border && adapter === "global" ? <PaneEdge colors={theme.colors} /> : null}
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: values.gap }}>
      {(["left", "centre", "right"] as const).map((group) => <View key={group} testID={`status-region-${group}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: group === "right" ? "flex-end" : group === "centre" ? "center" : "flex-start", gap: values.gap, minWidth: 0, flexShrink: 1, ...(group === "left" ? { marginRight: "auto" as const } : {}), ...(group === "centre" ? { flex: 1 } : {}) }}>{shown.filter(({ item }) => item.group === group).map((entry, index) => <View key={entry.item.id} style={{ flexDirection: "row", alignItems: "center", gap: values.gap, minWidth: 0, flexShrink: 1 }}>{index && values.separator !== "none" ? <View style={{ width: values.separator === "dot" ? 2 : 1, height: values.separator === "dot" ? 2 : 10, borderRadius: values.separator === "dot" ? 1 : 0, opacity: 0.6, backgroundColor: theme.colors.border }} /> : null}<StatusButton reading={entry.reading} values={values} theme={theme} onPress={(from) => press(entry, from)} /></View>)}</View>)}
    </View>
    {hidden.length ? <Pressable accessibilityRole="button" accessibilityLabel={`Show ${hidden.length} more status items`} onPress={(event) => { setMore(!more); setDetail(null); setAnchor(anchorOf(event)); }} style={{ minWidth: 24, height: values.height, alignItems: "center", justifyContent: "center" }}><Icon name="Ellipsis" size={values.iconSize} color={theme.colors.foregroundMuted} /></Pressable> : null}
    {detail || more ? <Modal transparent animationType="none" onRequestClose={close}><Pressable accessibilityRole="button" accessibilityLabel="Dismiss status details" onPress={close} style={{ flex: 1 }} /><View testID="morphise-status-popover" accessibilityRole="summary" style={{ position: "absolute", ...popoverPlace(anchor, width, windowHeight, values.height + STATUS_BAR_PAD * 2, detail?.id === "ports"), maxHeight: 320, paddingVertical: 10, paddingLeft: 12, paddingRight: 32, gap: 4, backgroundColor: popoverFill(theme.colors), borderWidth: 1, borderColor: popoverEdge(theme.colors), borderRadius: 8, shadowColor: "rgba(0, 0, 0, 0.20)", shadowOffset: { width: 0, height: 4 }, shadowRadius: 8 }}>
      <ScrollView contentContainerStyle={{ gap: 4 }}>{detail?.id === "awake" ? <AwakeChoices state={awakeNow} busy={awakeBusy} onPick={(mode) => void pickAwake(mode)} theme={theme} textSize={values.textSize} /> : detail?.id === "ports" ? <PortsList rows={portRows} error={ports?.error} stopping={stopping} onStop={(row) => void stopPort(row)} theme={theme} textSize={values.textSize} /> : detail ? <><Text style={{ color: theme.colors.foreground, fontSize: scaledFont(theme, "sm", values.textSize), fontWeight: "600" }}>{STATUS_LABELS[detail.id]} <Text style={{ fontWeight: "400", color: theme.colors.foregroundMuted }}>{detail.text}</Text></Text><Text selectable style={{ color: theme.colors.foregroundMuted, fontSize: scaledFont(theme, "sm", values.textSize), lineHeight: Math.round(scaledFont(theme, "sm", values.textSize) * 1.45) }}>{detail.detail}</Text></> : hidden.map((entry) => <StatusButton key={entry.item.id} reading={entry.reading} values={{ ...values, display: "both" }} theme={theme} onPress={(from) => press(entry, from ?? anchor)} />)}</ScrollView>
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

// The bar's top line: one line across the whole window, over the side panels too, so the bar reads as one band under the
// sidebar, the chat and the Explorer panel alike.
function PaneEdge({ colors }: { colors: PluginSurfaceProps["theme"]["colors"] }) {
  return <View testID="morphise-status-bar-edge" pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, backgroundColor: barBorder(colors) }} />;
}

// The bar is a desktop and web feature only: the iOS and Android apps never draw it, whatever this device's switch says.
const BAR_PLATFORM = Platform.OS === "web";

export function StatusBarItem(props: PluginSidebarItemProps & { client: PluginClientContext }) {
  if (!BAR_PLATFORM) return null;
  return <WebStatusBarItem {...props} />;
}

function WebStatusBarItem(props: PluginSidebarItemProps & { client: PluginClientContext }) {
  const stored = useSettings(statusBarSettings);
  const hostedByView = useSyncExternalStore(subscribeViewHosts, viewHosting, () => false);
  return stored.status === "ready" && stored.values.enabled && !hostedByView ? <ActiveStatusBar {...props} values={{ ...stored.values, ...STATUS_LOOK }} /> : null;
}

/** The status bar inside Morphise's sidebar view, so it shows whatever Settings > Sidebar > Footer holds. */
export function StatusBarHost(props: Pick<PluginSidebarItemProps, "theme" | "layout">) {
  return BAR_PLATFORM ? <WebStatusBarHost {...props} /> : null;
}

function WebStatusBarHost({ theme, layout }: Pick<PluginSidebarItemProps, "theme" | "layout">) {
  const stored = useSettings(statusBarSettings);
  const hosts = useHosts();
  // Draws only after the footer copy has stood down, so this copy, not that one, takes the window-wide place.
  const [claimed, setClaimed] = useState(false);
  useEffect(() => { changeViewHosts(1); setClaimed(true); return () => changeViewHosts(-1); }, []);
  const host = hosts.find((value) => value.status === "online") ?? hosts[0];
  if (!claimed || !statusClient || !host || stored.status !== "ready" || !stored.values.enabled) return null;
  return <ActiveStatusBar client={statusClient} values={{ ...stored.values, ...STATUS_LOOK }} theme={theme} layout={layout} host={{ id: host.serverId, label: host.label }} currentScreen={null} openScreen={() => {}} openPopover={() => {}} />;
}

export function StatusBarSettingsScreen(props: PluginSurfaceProps & { client: PluginClientContext }) {
  return <PopoverHost><StatusBarPreferences {...props} /></PopoverHost>;
}

// The bar's look and items are fixed; this device only turns it on or off.
function StatusBarPreferences({ theme, layout }: PluginSurfaceProps & { client: PluginClientContext }) {
  const stored = useSettings(statusBarSettings), t = useTokens(theme, layout.compact);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const enabled = stored.status === "ready" ? stored.values.enabled : true;
  const save = async (next: boolean) => { if (stored.status !== "ready" || pending.current) return; pending.current = true; setBusy(true); setError(null); try { if (!await stored.save({ ...stored.values, enabled: next }, stored.revision)) setError("Could not save the status bar setting. Reload settings and try again."); } finally { pending.current = false; setBusy(false); } };
  const disabled = busy || stored.status !== "ready" || stored.saving;
  return <View style={{ width: "100%", gap: 16 }}><Text style={t.text.meta}>This device only. A thin bar along the bottom on desktop and web, with provider usage, focus mode, the branch, uncommitted changes and today's tokens at the left and agent ports and the connection at the right. Not shown in the iOS and Android apps.</Text><Button t={t} label={enabled ? "Status bar: on" : "Status bar: off"} disabled={disabled} onPress={() => void save(!enabled)} />
    {stored.status !== "ready" ? <Text accessibilityRole="alert" style={t.text.danger}>{stored.status === "loading" ? "Loading the status bar setting…" : "The status bar setting could not be loaded. Stored values have not been overwritten."}</Text> : null}
    {error || stored.saveError ? <Text accessibilityRole="alert" style={t.text.danger}>{error ?? String(stored.saveError)}</Text> : null}
  </View>;
}

export function registerStatusBar(client: PluginClientContext) {
  statusClient = client;
  const settings = provideSettingsPage("status-bar", (props) => <StatusBarSettingsScreen {...props} client={client} />);
  const footer = client.addSidebarFooterItem({ id: "status-bar", title: "Status bar", Component: (props) => <StatusBarItem {...props} client={client} /> });
  return () => { footer(); settings(); if (statusClient === client) statusClient = null; };
}
