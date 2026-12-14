// Ported from Botwise (monarchmaisuriya/botwise-paseo-plugin, see NOTICE.md): client/status-indicator.tsx, client/status-model.ts and the Bots header in client/bot-chats.tsx
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Text, View } from "react-native";
import { statusColor } from "./ui/hues";
import type { Tokens } from "./ui/kit";

// The state marks and header counts of the sidebar's Bots section, so Morphise's Quick Chats header reads the same beside it: a dot inside a ring that turns while working, and spins slowly while waiting on you or unread; a failed ring stands
// still; done is a plain faded dot. Header counts sit in this order: an amber "N waiting" pill, a red failed count, a green unread
// count, and a blue working pill. Motion stops when the system asks for reduced motion or the app is in the background.
export type SectionState = "needs_input" | "failed" | "running" | "attention" | "done";

const MOTION: Record<SectionState, { label: string; duration: number; ring: boolean }> = {
  running: { label: "Working", duration: 800, ring: true },
  needs_input: { label: "Needs input", duration: 3200, ring: true },
  failed: { label: "Failed", duration: 0, ring: true },
  attention: { label: "Unread result", duration: 3200, ring: true },
  done: { label: "Idle / done", duration: 0, ring: false },
};

let motionAllowed = false;
const listeners = new Set<() => void>();
let release: (() => void) | undefined;

function subscribeMotion(listener: () => void): () => void {
  listeners.add(listener);
  if (!release) {
    let alive = true, reduced = true, changed = false, active = AppState.currentState === "active";
    const update = () => {
      if (!alive) return;
      const next = !reduced && active;
      if (motionAllowed === next) return;
      motionAllowed = next;
      listeners.forEach((notify) => notify());
    };
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => { changed = true; reduced = value; update(); });
    const app = AppState.addEventListener("change", (value) => { active = value === "active"; update(); });
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (!changed) { reduced = value; update(); } }, () => { reduced = true; update(); });
    release = () => { alive = false; motion.remove(); app.remove(); motionAllowed = false; };
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { release?.(); release = undefined; }
  };
}

/** Whether marks may move: not when the system asks for reduced motion, nor while the app is in the background. */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribeMotion, () => motionAllowed, () => false);
}

export function SectionStatusMark({ state, colors, size = 10 }: { state: SectionState; colors: Tokens["c"]; size?: number }) {
  const allowed = useMotionAllowed();
  const rotation = useRef(new Animated.Value(0)).current;
  const motion = MOTION[state];
  useEffect(() => {
    rotation.setValue(0);
    if (!allowed || !motion.duration) return;
    const loop = Animated.loop(Animated.timing(rotation, { toValue: 1, duration: motion.duration, easing: Easing.linear, isInteraction: false, useNativeDriver: Platform.OS !== "web" }));
    loop.start();
    return () => { loop.stop(); rotation.stopAnimation(); rotation.setValue(0); };
  }, [allowed, motion.duration, rotation]);
  const color = statusColor(colors, state);
  const stroke = size / 8;
  return <View testID={`morphise-section-status-${state}`} accessible={false} style={{ width: size, height: size, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
    <View style={{ width: size / 2, height: size / 2, borderRadius: size, backgroundColor: color, opacity: state === "done" ? 0.6 : 1 }} />
    {motion.ring ? <>
      <View style={{ position: "absolute", width: size, height: size, borderRadius: size, borderWidth: stroke, borderColor: color, opacity: 0.3 }} />
      {motion.duration ? <Animated.View style={{ position: "absolute", width: size, height: size, borderRadius: size, borderWidth: stroke, borderColor: "transparent", borderTopColor: color, opacity: 0.9, transform: [{ rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }} /> : null}
    </> : null}
  </View>;
}

export type SectionCounts = { waiting: number; failed: number; unread: number; working: number };

/** The counts after a section title, as the Bots section shows them. */
export function SectionStatusCounts({ t, counts, testID }: { t: Tokens; counts: SectionCounts; testID: string }) {
  const c = t.c;
  const plain = (state: SectionState, count: number, kind: string, label: string) => <View testID={`${testID}-${kind}`} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
    <SectionStatusMark state={state} colors={c} />
    <Text style={{ color: statusColor(c, state), fontSize: 10 }}>{count}</Text>
  </View>;
  return <>
    {counts.waiting ? <View testID={`${testID}-waiting`} accessibilityLabel={`${counts.waiting} waiting for you`} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, height: 16, borderRadius: 8, flexShrink: 1, minWidth: 0, backgroundColor: `${c.statusWarning}22` }}>
      <SectionStatusMark state="needs_input" colors={c} />
      <Text numberOfLines={1} style={{ color: c.statusWarning, fontSize: 10, fontWeight: "600" }}>{counts.waiting} waiting</Text>
    </View> : null}
    {counts.failed ? plain("failed", counts.failed, "failed", `${counts.failed} failed`) : null}
    {counts.unread ? plain("attention", counts.unread, "unread", `${counts.unread} finished, not yet seen`) : null}
    {counts.working ? <View testID={`${testID}-working`} accessibilityLabel={`${counts.working} working`} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, height: 16, borderRadius: 8, flexShrink: 0, backgroundColor: `${c.accent}22` }}>
      <SectionStatusMark state="running" colors={c} />
      <Text numberOfLines={1} style={{ color: c.accent, fontSize: 10, fontWeight: "600" }}>{counts.working}</Text>
    </View> : null}
  </>;
}
