import { useEffect, useRef, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Platform, View } from "react-native";
import { STATUS_SPIN_MS, type StatusDot, type StatusSpin } from "../shared/status-dot";
import { statusDotColor, withAlpha } from "./ui/hues";
import type { Tokens } from "./ui/kit";
import { STATUS_DOT_ATTRIBUTE, STATUS_SPIN_ATTRIBUTE } from "./polish/web/status-dots";

const WEB = Platform.OS === "web";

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

// A status as a mini spinner: a faint ring in the status colour with one bright quarter turning round it, fast while working
// and slow otherwise. On the web the turning is the shared status stylesheet, so sidebar rows and agent tabs turn alike and
// reduced motion stills both; the iOS and Android apps load no stylesheet, so there the ring turns with React Native's own
// animation at the same speeds and stops for reduced motion or in the background. With `halo`, it sits in a disc of that
// colour so it reads as cut out of what it overlaps.
export function StatusSpinner({ dot, spin, colors, size, stroke, halo, testID }: { dot: StatusDot; spin: StatusSpin; colors: Tokens["c"]; size: number; stroke: number; halo?: { width: number; color: string }; testID?: string }) {
  const color = statusDotColor(colors, dot);
  const style = { width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: withAlpha(color, 0.3) ?? color, borderTopColor: color };
  const ring = WEB
    ? <View {...({ dataSet: { [STATUS_DOT_ATTRIBUTE]: dot, [STATUS_SPIN_ATTRIBUTE]: spin } } as object)} testID={testID} style={style} />
    : <NativeRing spin={spin} testID={testID} style={style} />;
  if (!halo) return ring;
  const box = size + halo.width * 2;
  return <View style={{ width: box, height: box, borderRadius: box / 2, backgroundColor: halo.color, alignItems: "center", justifyContent: "center" }}>{ring}</View>;
}

function NativeRing({ spin, testID, style }: { spin: StatusSpin; testID?: string; style: object }) {
  const allowed = useMotionAllowed();
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rotation.setValue(0);
    if (!allowed) return;
    const loop = Animated.loop(Animated.timing(rotation, { toValue: 1, duration: STATUS_SPIN_MS[spin], easing: Easing.linear, isInteraction: false, useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); rotation.stopAnimation(); };
  }, [allowed, spin, rotation]);
  return <Animated.View testID={testID} style={[style, { transform: [{ rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]} />;
}
