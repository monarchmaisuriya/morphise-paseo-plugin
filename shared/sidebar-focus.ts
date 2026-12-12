import { z } from "zod";
import { INDICATORS, type Indicator } from "./profile";
import { formatElapsed } from "./time-text";

export const FOCUS_TABS = ["all", "active", "asking"] as const;
export type FocusTab = typeof FOCUS_TABS[number];
const states = z.array(z.enum(INDICATORS)).min(1).max(INDICATORS.length).refine((values) => new Set(values).size === values.length, "Choose each state once");
const tab = (label: string, defaults: Indicator[]) => z.object({ enabled: z.boolean().default(true), label: z.string().trim().min(1).max(24).default(label), states: states.default(defaults) }).prefault({});
export const focusTabsSchema = z.object({ all: tab("All", [...INDICATORS]), active: tab("Active", ["running", "waiting"]), asking: tab("Asking", ["needs_input", "failed"]) }).prefault({});
export type FocusTabs = z.infer<typeof focusTabsSchema>;
interface FocusState { focusTabsEnabled: boolean; focusTab: FocusTab; focusSelected?: Exclude<FocusTab, "all">[]; focusTabs: FocusTabs; }
export function focusSelection(state: FocusState): FocusTab {
  return focusSelections(state)[0] ?? "all";
}
export function focusSelections(state: FocusState): FocusTab[] {
  if (!state.focusTabsEnabled) return ["all"];
  if (state.focusSelected?.length === 0) return ["all"];
  const selected: readonly FocusTab[] = state.focusSelected ?? [state.focusTab];
  const enabled = FOCUS_TABS.filter((key) => selected.includes(key) && state.focusTabs[key].enabled);
  return enabled.length ? enabled : [FOCUS_TABS.find((key) => state.focusTabs[key].enabled) ?? "all"];
}
export function toggleFocus(state: FocusState, tab: FocusTab): { focusTab: FocusTab; focusSelected: Exclude<FocusTab, "all">[] } {
  const selected = focusSelections(state).filter((key): key is Exclude<FocusTab, "all"> => key !== "all");
  const focusSelected = tab === "all" ? [] : selected.includes(tab) ? selected.filter((key) => key !== tab) : [...selected, tab];
  return { focusTab: focusSelected[0] ?? "all", focusSelected };
}
export function focusStatuses(state: FocusState): Indicator[] {
  const selected = focusSelections(state);
  return selected.includes("all") ? [] : [...new Set(selected.flatMap((key) => state.focusTabs[key].states))];
}
export function sidebarSummary(states: readonly Indicator[]) {
  return { total: states.length, running: states.filter((value) => value === "running").length, asking: states.filter((value) => value === "needs_input" || value === "failed").length, unread: states.filter((value) => value === "attention").length };
}
export function semanticLine(indicator: Indicator, reason: string | null, checkpoint: { blocked: string; verified: string } | null): { text: string; tone: "warning" | "danger" | "muted" } | null {
  if (indicator === "needs_input") return { text: `Permission needed${reason ? ` · ${reason}` : ""}`, tone: "warning" };
  if (indicator === "failed") return { text: `Failed${reason ? ` · ${reason}` : ""}`, tone: "danger" };
  if (indicator === "running") return null;
  if (checkpoint?.blocked.trim()) return { text: `Checkpoint blocker · ${checkpoint.blocked.trim()}`, tone: "warning" };
  if (checkpoint?.verified.trim()) return { text: `Checkpoint · ${checkpoint.verified.trim()}`, tone: "muted" };
  return indicator === "attention" ? { text: "New result to review", tone: "muted" } : null;
}
export function sidebarTime(indicator: Indicator, enteredAt: string | null, activity: string | null | readonly (string | null)[], now: Date, stateTime: boolean) {
  return sidebarTimestamp(enteredAt, (typeof activity === "string" || activity === null ? [activity] : activity).map((at) => ({ at, label: "Last activity" })), now, stateTime)?.elapsed ?? null;
}

export function sidebarTimestamp(enteredAt: string | null, activity: readonly { at: string | null; label: string }[], now: Date, stateTime: boolean) {
  const valid = (value: string | null) => value !== null && Number.isFinite(Date.parse(value)) && Date.parse(value) <= +now;
  const source = stateTime && valid(enteredAt) ? { at: enteredAt, label: "Current state began" } : activity.find((value) => valid(value.at));
  return source?.at ? { at: source.at, label: source.label, elapsed: formatElapsed(source.at, now) } : null;
}
