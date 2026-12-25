// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/switcher.tsx
import type { PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import type { PluginButtonIconProps, PluginButtonRegistration } from "@getpaseo/plugin/client";
import { useWorkspace, useWorkspaces } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import { getClient } from "./store";
import { SWITCH_LABEL } from "./web";

/**
 * Workspace switcher in the floating header: the workspaces you used last sit as small islands next
 * to the open workspace's title. They are Paseo header buttons on the open workspace; the island CSS
 * moves them next to the title. Web and desktop only: it follows the window's route.
 */

const SLOTS = 3;
const RECENT_KEY = "@morphise-islands:recent-workspaces";

declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
declare const location: { pathname: string };
declare const history: { pushState(state: unknown, title: string, url: string): void };
declare const document: { querySelectorAll(selector: string): ArrayLike<{ click(): void }> } | undefined;
declare function dispatchEvent(event: unknown): boolean;
declare const PopStateEvent: new (type: string, init?: { state?: unknown }) => unknown;

type Route = { serverId: string; workspaceSegment: string; workspaceId: string };

function readRoute(): Route | null {
  const match = /^\/h\/([^/]+)\/workspace\/([^/?#]+)/.exec(location.pathname);
  if (!match) return null;
  const segment = decodeURIComponent(match[2]);
  return { serverId: decodeURIComponent(match[1]), workspaceSegment: match[2], workspaceId: decodeSegment(segment) };
}

function decodeSegment(segment: string): string {
  if (!segment.startsWith("b64_")) return segment;
  try {
    const b64 = segment.slice(4).replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    return decodeURIComponent(Array.from(binary, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
  } catch {
    return segment;
  }
}

function encodeSegment(id: string): string {
  if (/^[A-Za-z0-9_-]+$/.test(id)) return id;
  const bytes = encodeURIComponent(id).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return "b64_" + btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Opens a workspace: through its sidebar row when it is on screen, else through the route. */
export function openWorkspace(serverId: string, workspaceId: string) {
  const row = document?.querySelectorAll(`[data-testid="sidebar-workspace-row-${serverId}:${workspaceId}"]`)[0];
  if (row) {
    row.click();
    return;
  }
  history.pushState(null, "", `/h/${encodeURIComponent(serverId)}/workspace/${encodeSegment(workspaceId)}`);
  dispatchEvent(new PopStateEvent("popstate", { state: null }));
}

/** Follows the route; Paseo's router does not tell plugins which workspace is open. */
function useRoute(): Route | null {
  const [route, setRoute] = useState<Route | null>(() => (Platform.OS === "web" ? readRoute() : null));
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const timer = setInterval(() => {
      const next = readRoute();
      setRoute((current) =>
        current?.serverId === next?.serverId && current?.workspaceId === next?.workspaceId ? current : next,
      );
    }, 400);
    return () => clearInterval(timer);
  }, []);
  return route;
}

interface Candidate {
  id: string;
  label: string;
  indicator: PluginWorkspaceSnapshot["indicator"];
}

/** Reads one workspace for the switcher; renders nothing. */
function Probe({ id, onRead }: { id: string; onRead(id: string, value: Candidate | null): void }) {
  const snapshot = useWorkspace(id);
  const label = snapshot ? snapshot.title || snapshot.name : null;
  const usable = snapshot !== null && snapshot.archivingAt === null;
  const indicator = snapshot?.indicator ?? "done";
  useEffect(() => {
    onRead(id, usable && label ? { id, label, indicator } : null);
  }, [id, usable, label, indicator, onRead]);
  return null;
}

/**
 * Paseo's sidebar status marks: a green dot when an agent finished and you have not looked yet, a
 * faint dot when idle, a turning blue ring while working, an open ring while waiting, amber when it
 * needs you, red when it failed. Paseo's status-dot colors are not in the plugin theme, so they are
 * copied here per appearance.
 */
const DOTS = {
  light: { success: "#299f51", danger: "#f12e2f", warning: "#b37824", running: "#268ae0" },
  dark: { success: "#35c264", danger: "#f7796d", warning: "#db932e", running: "#5caaf6" },
};
const DOT = 6;
const RING = DOT + 6;

function isDark(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

function Ring({ color, spinning, withDot }: { color: string; spinning: boolean; withDot: boolean }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!spinning) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [spinning, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const ring = { position: "absolute" as const, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1.5 };
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      <View style={[ring, { borderColor: color, opacity: 0.3 }]} />
      {spinning ? (
        <Animated.View
          style={[ring, { borderColor: "transparent", borderTopColor: color, opacity: 0.9, transform: [{ rotate }] }]}
        />
      ) : null}
      {withDot ? <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color }} /> : null}
    </View>
  );
}

function makeStatus(indicator: Candidate["indicator"]) {
  return function WorkspaceStatus(props: PluginButtonIconProps) {
    const dots = isDark(props.theme.colors.surface0) ? DOTS.dark : DOTS.light;
    const size = props.size ?? 16;
    let mark;
    if (indicator === "running") mark = <Ring color={dots.running} spinning withDot />;
    else if (indicator === "waiting") mark = <Ring color={dots.running} spinning={false} withDot={false} />;
    else {
      const color =
        indicator === "attention" ? dots.success
        : indicator === "needs_input" ? dots.warning
        : indicator === "failed" ? dots.danger
        : props.theme.colors.foregroundMuted;
      mark = <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color, opacity: indicator === "done" ? 0.35 : 1 }} />;
    }
    return <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>{mark}</View>;
  };
}

// Ready (finished, not yet seen) first, then everything still going, then what is done.
const ORDER: Record<string, number> = { attention: 0, needs_input: 1, running: 2, waiting: 3, failed: 4, done: 5 };

export function WorkspaceSwitcher({ enabled }: { enabled: boolean }) {
  const route = useRoute();
  const serverId = route?.serverId ?? "";
  const activeId = route?.workspaceId ?? null;

  // Most recently opened first, kept across restarts.
  const [recent, setRecent] = useState<string[]>(readRecent);
  useEffect(() => {
    if (!activeId) return;
    setRecent((current) => {
      if (current[0] === activeId) return current;
      const next = [activeId, ...current.filter((id) => id !== activeId)].slice(0, 20);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [activeId]);

  // Topped up with the host's most recently prompted workspaces until there are enough.
  const latest = useWorkspaces({ hosts: [serverId], orderBy: ["lastPromptAt", "desc"] });
  const candidateIds = useMemo(() => {
    const ids: string[] = [];
    for (const id of [...recent, ...latest.map((ref) => ref.id)]) {
      if (id !== activeId && !ids.includes(id)) ids.push(id);
      if (ids.length >= SLOTS * 3) break;
    }
    return ids;
  }, [recent, latest, activeId]);

  const [read, setRead] = useState<Record<string, Candidate | null>>({});
  const onRead = useCallback((id: string, value: Candidate | null) => {
    setRead((current) => {
      const old = current[id];
      if (old === value || (old && value && old.label === value.label && old.indicator === value.indicator)) return current;
      return { ...current, [id]: value };
    });
  }, []);
  const shown = useMemo(
    () =>
      candidateIds
        .map((id) => read[id])
        .filter((c): c is Candidate => Boolean(c))
        .slice(0, SLOTS)
        .map((c, recency) => ({ c, recency }))
        .sort((a, b) => (ORDER[a.c.indicator] ?? 9) - (ORDER[b.c.indicator] ?? 9) || a.recency - b.recency)
        .map(({ c }) => c),
    [candidateIds, read],
  );

  // Header buttons belong to one workspace, so they are registered again on every switch.
  const registrations = useRef<PluginButtonRegistration[]>([]);
  const shownKey = shown.map((c) => `${c.id}|${c.label}|${c.indicator}`).join("\n");
  useEffect(() => {
    const client = getClient();
    if (!enabled || !client || !activeId || Platform.OS !== "web") return;
    registrations.current = shown.map((candidate, index) =>
      client.addHeaderButton({
        id: `switch-${index}`,
        workspaceId: activeId,
        button: {
          title: `${SWITCH_LABEL}${candidate.label}`,
          label: candidate.label,
          icon: makeStatus(candidate.indicator),
          behavior: { kind: "action", onPress: () => openWorkspace(serverId, candidate.id) },
        },
      }),
    );
    return () => {
      for (const registration of registrations.current) registration.remove();
      registrations.current = [];
    };
    // shownKey stands in for shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, activeId, serverId, shownKey]);

  if (!enabled || Platform.OS !== "web") return null;
  return (
    <>
      {candidateIds.map((id) => (
        <Probe key={id} id={id} onRead={onRead} />
      ))}
    </>
  );
}
