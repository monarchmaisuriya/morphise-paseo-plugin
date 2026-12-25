import type { ChatLine } from "./chat-brief";
import { INDICATORS, type Indicator } from "./profile";
import { formatElapsed } from "./time-text";

export const FOCUS_TABS = ["all", "active", "asking"] as const;
export type FocusTab = typeof FOCUS_TABS[number];
// The sidebar's status tabs and what each holds are fixed: All, Active (running) and Asking (waiting on you, failed, unread).
export const FOCUS_TAB_SETUP: Readonly<Record<FocusTab, { label: string; states: readonly Indicator[] }>> = {
  all: { label: "All", states: ["needs_input", "failed", "running", "attention", "done"] },
  active: { label: "Active", states: ["running"] },
  asking: { label: "Asking", states: ["needs_input", "failed", "attention"] },
};
interface FocusState { focusTab: FocusTab; focusSelected?: Exclude<FocusTab, "all">[]; }
export function focusSelection(state: FocusState): FocusTab {
  return focusSelections(state)[0] ?? "all";
}
export function focusSelections(state: FocusState): FocusTab[] {
  if (state.focusSelected?.length === 0) return ["all"];
  const selected: readonly FocusTab[] = state.focusSelected ?? [state.focusTab];
  const enabled = FOCUS_TABS.filter((key) => selected.includes(key));
  return enabled.length ? enabled : ["all"];
}
export function toggleFocus(state: FocusState, tab: FocusTab): { focusTab: FocusTab; focusSelected: Exclude<FocusTab, "all">[] } {
  const selected = focusSelections(state).filter((key): key is Exclude<FocusTab, "all"> => key !== "all");
  const focusSelected = tab === "all" ? [] : selected.includes(tab) ? selected.filter((key) => key !== tab) : [...selected, tab];
  return { focusTab: focusSelected[0] ?? "all", focusSelected };
}
export function focusStatuses(state: FocusState): Indicator[] {
  const selected = focusSelections(state);
  return selected.includes("all") ? [] : [...new Set(selected.flatMap((key) => FOCUS_TAB_SETUP[key].states))];
}
export function sidebarSummary(states: readonly Indicator[]) {
  return { total: states.length, running: states.filter((value) => value === "running").length, asking: states.filter((value) => value === "needs_input" || value === "failed").length, unread: states.filter((value) => value === "attention").length };
}
export function semanticLine(indicator: Indicator, reason: string | null): { text: string; tone: "warning" | "danger" | "muted" } | null {
  if (indicator === "needs_input") return { text: `Permission needed${reason ? ` · ${reason}` : ""}`, tone: "warning" };
  if (indicator === "failed") return { text: `Failed${reason ? ` · ${reason}` : ""}`, tone: "danger" };
  if (indicator === "running") return null;
  return indicator === "attention" ? { text: "New result to review", tone: "muted" } : null;
}
// A row's second line: what stops the chat, then what it asks or has ready, then its latest message. Text to paste shows
// only while the result is unread, so it never hides the latest message for good.
export function rowLine(indicator: Indicator, reason: string | null, line: ChatLine | null, preview: string | null): { text: string; tone: "warning" | "danger" | "muted" } | null {
  if (indicator === "failed" || (indicator === "needs_input" && (reason !== null || line?.kind !== "question"))) return semanticLine(indicator, reason);
  if (line?.kind === "question" && indicator !== "running") return { text: `Waiting on you · ${line.text}`, tone: "warning" };
  if (line?.kind === "paste" && indicator === "attention") return { text: `Ready to paste · ${line.text}`, tone: "muted" };
  return preview === null ? null : { text: preview, tone: "muted" };
}
export function sidebarTime(indicator: Indicator, enteredAt: string | null, activity: string | null | readonly (string | null)[], now: Date, stateTime: boolean) {
  return sidebarTimestamp(enteredAt, (typeof activity === "string" || activity === null ? [activity] : activity).map((at) => ({ at, label: "Last activity" })), now, stateTime)?.elapsed ?? null;
}

export function sidebarTimestamp(enteredAt: string | null, activity: readonly { at: string | null; label: string }[], now: Date, stateTime: boolean) {
  const valid = (value: string | null) => value !== null && Number.isFinite(Date.parse(value)) && Date.parse(value) <= +now;
  const source = stateTime && valid(enteredAt) ? { at: enteredAt, label: "Current state began" } : activity.find((value) => valid(value.at));
  return source?.at ? { at: source.at, label: source.label, elapsed: formatElapsed(source.at, now) } : null;
}
