// How Activities uses colour and motion: a tinted capsule or mark for each state, a hue on a bar, and short movements that say what
// changed. A setting on this device turns both off; reduced motion stills the movements by itself.
import { useSettings } from "@getpaseo/plugin/client";
import { createContext, type ReactNode, useContext, useRef } from "react";
import { Animated, Platform, Text, View, type ViewStyle } from "react-native";
import { activityCardSettings } from "../shared/activities-cards";
import type { BriefState } from "../shared/chat-brief";
import { useDeviceValue } from "./device-choices";
import { useTween } from "./polish/rows/row";
import { StatusSpinner } from "./status-spinner";
import { type CardHue, cardHue, statusColor, withAlpha } from "./ui/hues";
import { Icon, type Tokens } from "./ui/kit";

const ColorAndMotion = createContext(true);
export function ActivitiesLook({ children }: { children: ReactNode }) {
  const [on] = useDeviceValue(useSettings(activityCardSettings), "colorAndMotion", true);
  return <ColorAndMotion.Provider value={on}>{children}</ColorAndMotion.Provider>;
}

const MOVE_MS = 180, FILL_MS = 300;
/** How long a movement takes; none when the setting is off. */
const useDuration = (ms: number) => (useContext(ColorAndMotion) ? ms : 0);

/** What a mark in a card is about, as a colour; gray when the setting is off. */
export function useCardHue(t: Tokens, hue: CardHue): string {
  return useContext(ColorAndMotion) ? cardHue(t.c, hue) : t.c.foregroundMuted;
}

/** A short word in a capsule. One with a colour is tinted with it, so a state reads at a glance; one without is gray.
 * `mark`: a small sign before the word. */
export function Pill({ t, text, color, mark }: { t: Tokens; text: string; color?: string; mark?: ReactNode }) {
  const hue = useContext(ColorAndMotion) ? color : undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: withAlpha(hue ?? t.c.foreground, hue ? 0.14 : 0.08) ?? "transparent" }}>
      {mark}
      <Text numberOfLines={1} style={[t.text.meta, { fontVariant: ["tabular-nums"] }, hue ? { color: hue, fontWeight: "500" } : null]}>{text}</Text>
    </View>
  );
}

/** A check for something finished: green, drawn a little faint so a long list of them stays calm. */
export function DoneMark({ t, size }: { t: Tokens; size: number }) {
  const done = useCardHue(t, "done");
  return <Icon name="CircleCheck" size={size} color={withAlpha(done, 0.75) ?? done} />;
}

/** Eases a background in and out under the pointer. The iOS and Android apps have no pointer to follow. */
export function useHoverFade(): ViewStyle | null {
  const duration = useDuration(120);
  return Platform.OS === "web" && duration ? ({ transitionProperty: "background-color", transitionDuration: `${duration}ms` } as object) : null;
}

/** An arrow that points right while folded and turns down as what it opens shows. */
export function FoldArrow({ t, open, size }: { t: Tokens; open: boolean; size: number }) {
  const turn = useTween(open ? 1 : 0, useDuration(MOVE_MS));
  return <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}><Icon name="ChevronRight" size={size} color={t.c.foregroundMuted} /></Animated.View>;
}

/** Fades in what a press has just opened. With `when` false it is simply there. */
export function Reveal({ when = true, children }: { when?: boolean; children: ReactNode }) {
  const duration = useDuration(MOVE_MS);
  const shown = useTween(1, duration, when && duration ? 0 : 1);
  return <Animated.View style={{ opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) }] }}>{children}</Animated.View>;
}

/** The filled part of a bar, `share` from 0 to 1. It grows to a new share instead of jumping. */
export function Fill({ share, color, height }: { share: number; color?: string; height: number }) {
  // Widths are laid out, so the native driver cannot move them.
  const width = useTween(share, useDuration(FILL_MS), share, false);
  return <Animated.View style={{ height, width: width.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }), backgroundColor: color }} />;
}

/** Something under way: a turning ring, or a still mark when the setting is off. */
export function RunningMark({ t, size }: { t: Tokens; size: number }) {
  return useContext(ColorAndMotion) ? <StatusSpinner dot="running" spin="fast" colors={t.c} size={size} stroke={2} /> : <Icon name="CircleDot" size={size} color={statusColor(t.c, "running")} />;
}

function stateColor(t: Tokens, state: BriefState): string {
  return state === "waiting" ? t.c.statusWarning : state === "failed" ? t.c.statusDanger : state === "working" ? statusColor(t.c, "running") : state === "done" ? t.c.statusSuccess : t.c.foregroundMuted;
}

const STATE_ICON: Record<Exclude<BriefState, "working">, string> = { waiting: "Hand", failed: "CircleX", done: "CircleCheck", idle: "Circle" };
/** A chat's state as a capsule in its colour: its mark, then its word. An idle chat's is gray. */
export function StatePill({ t, state, label }: { t: Tokens; state: BriefState; label: string }) {
  return <Pill t={t} text={label} color={state === "idle" ? undefined : stateColor(t, state)} mark={<StateMark t={t} state={state} size={12} />} />;
}

/** A chat's state as a mark; its words stand beside it. */
export function StateMark({ t, state, size }: { t: Tokens; state: BriefState; size: number }) {
  return <Settle mark={state}>{state === "working" ? <RunningMark t={t} size={size} /> : <Icon name={STATE_ICON[state]} size={size} color={stateColor(t, state)} />}</Settle>;
}

export type StepState = "completed" | "in_progress" | "pending";
/** How far a step is. `running` is false for a step left under way by a chat that has stopped. */
export function StepMark({ t, state, running, size }: { t: Tokens; state: StepState; running: boolean; size: number }) {
  return (
    <Settle mark={state}>
      {state === "in_progress" && running ? <RunningMark t={t} size={size} /> : state === "completed" ? <DoneMark t={t} size={size} />
        : <Icon name={state === "in_progress" ? "CircleDot" : "Circle"} size={size} color={t.c.foregroundMuted} />}
    </Settle>
  );
}

// A mark that changes while it shows grows into place, so a step that finishes is noticed. The first one is simply there.
function Settle({ mark, children }: { mark: string; children: ReactNode }) {
  const first = useRef(mark);
  const changed = useRef(false);
  if (first.current !== mark) changed.current = true;
  return <Grow key={mark} on={changed.current}>{children}</Grow>;
}
function Grow({ on, children }: { on: boolean; children: ReactNode }) {
  const duration = useDuration(MOVE_MS);
  const scale = useTween(1, duration, on && duration ? 0.5 : 1);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}
