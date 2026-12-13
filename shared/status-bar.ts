import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const STATUS_ITEMS = ["usage", "focus", "branch", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"] as const;
export type StatusItem = typeof STATUS_ITEMS[number];
export const STATUS_LABELS: Record<StatusItem, string> = { usage: "Provider usage", focus: "Focus mode", branch: "Branch", ports: "Agent ports", connection: "Connection", memory: "Application memory", cliUpdates: "CLI updates", changes: "Uncommitted changes", tokensToday: "Tokens today" };
type Group = "left" | "centre" | "right";
const item = (id: StatusItem, group: Group, visible = true) => ({ id, visible, group, action: "details" as "details" | "settings" | "none" });
export const statusBarSchema = z.object({
  // On unless this device saved it off: a saved document always holds its own value.
  enabled: z.boolean().default(true),
});
export const statusBarSettings = defineSettings({ id: "status-bar", scope: "device", version: 1, schema: statusBarSchema });

// The bar's look and items are fixed. Activity and today's counts sit at the left end, where-you-are facts (listening ports,
// the host) at the right, so the bar spans the window like a status bar. Memory and CLI updates have no data source and stay
// hidden; a press on an item opens its details.
export const STATUS_LOOK = {
  height: 24 as 24 | 28 | 32,
  textSize: 11 as 11 | 12 | 13,
  iconSize: 12 as 12 | 14 | 16,
  gap: 8,
  padding: 8,
  display: "both" as "both" | "icons" | "labels",
  separator: "none" as "none" | "line" | "dot",
  border: true,
  muted: false,
  precision: 0 as 0 | 1,
  refreshSeconds: 60,
  unavailable: "hide" as "show" | "hide",
  items: [item("usage", "left"), item("focus", "left"), item("branch", "left"), item("changes", "left"), item("ports", "right"), item("connection", "right"), item("memory", "right", false), item("cliUpdates", "right", false), item("tokensToday", "left")],
};
export type StatusBarSettings = z.output<typeof statusBarSchema> & typeof STATUS_LOOK;
export const STATUS_DEFAULTS: StatusBarSettings = { ...statusBarSchema.parse({}), ...STATUS_LOOK };

const DAY_START = (now: number) => { const day = new Date(now); day.setHours(0, 0, 0, 0); return +day; };
/** The start of the local day `now` falls in, and of the next one. */
export const localDay = (now: number) => { const from = DAY_START(now); const next = new Date(from); next.setDate(next.getDate() + 1); return { from, to: +next }; };

// Paseo's workspace `status`: "attention" is finished and not yet seen, "done" finished and seen. Seeing it stamps a new
// `statusEnteredAt`, so a workspace counts only when its last prompt was also today: one finished yesterday and opened
// today is not counted again.
const FINISHED = new Set(["attention", "done"]);

type FinishFields = { status: string; statusEnteredAt: string | null; lastPromptAt: string | null };

/** Whether a workspace finished today (local day): finished since midnight, after a prompt sent today. */
export function finishedToday(workspace: FinishFields, now: number): boolean {
  if (!FINISHED.has(workspace.status) || !workspace.statusEnteredAt || !workspace.lastPromptAt) return false;
  const { from } = localDay(now);
  const entered = Date.parse(workspace.statusEnteredAt), prompted = Date.parse(workspace.lastPromptAt);
  return entered >= from && prompted >= from && prompted <= entered;
}

/** Uncommitted changes as the bar shows them: "+2.1k −110", or "No changes". */
export function changesText(diff: { additions: number; deletions: number } | null): string {
  if (!diff || (diff.additions === 0 && diff.deletions === 0)) return "No changes";
  const short = (count: number) => (count >= 1000 ? `${count >= 10000 ? Math.floor(count / 1000) : Math.floor(count / 100) / 10}k` : String(count));
  return `+${short(diff.additions)} \u2212${short(diff.deletions)}`;
}

/** A token count as the status bar shows it: "950", "1.2k", "24k", "240M". */
export function compactTokens(count: number): string {
  const units: [number, string][] = [[1e9, "B"], [1e6, "M"], [1e3, "k"]];
  for (const [size, unit] of units) if (count >= size) { const value = count / size; return `${value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value)}${unit}`; }
  return String(Math.max(0, Math.floor(count)));
}
