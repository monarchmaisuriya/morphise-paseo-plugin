import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const STATUS_ITEMS = ["usage", "focus", "branch", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"] as const;
export type StatusItem = typeof STATUS_ITEMS[number];
export const STATUS_LABELS: Record<StatusItem, string> = { usage: "Provider usage", focus: "Focus mode", branch: "Branch", ports: "Agent ports", connection: "Connection", memory: "Application memory", cliUpdates: "CLI updates", changes: "Uncommitted changes", tokensToday: "Tokens today" };
// Items that took an earlier item's place keep its spot and visibility: Ports replaced Workspaces; Focus mode, Branch and
// Uncommitted changes replaced Running, Waiting and Done today, which repeated the sidebar's counts.
const REPLACED: Record<string, StatusItem> = { workspaces: "ports", running: "focus", waiting: "branch", doneToday: "changes" };
const itemId = z.preprocess((value) => (typeof value === "string" && value in REPLACED ? REPLACED[value] : value), z.enum(STATUS_ITEMS));
const TRIO: readonly StatusItem[] = ["focus", "branch", "changes"];
// Focus mode, Branch and Uncommitted changes always read in that order, from the first of their places in a saved list.
const trioInOrder = (items: ItemValue[]) => {
  const slots = items.flatMap((value, index) => (TRIO.includes(value.id) ? [index] : []));
  if (slots.length < 2) return items;
  const trio = TRIO.flatMap((id) => items.filter((value) => value.id === id));
  const rest = items.filter((value) => !TRIO.includes(value.id));
  return [...rest.slice(0, slots[0]!), ...trio, ...rest.slice(slots[0]!)];
};
const item = z.object({ id: itemId, visible: z.boolean(), group: z.enum(["left", "centre", "right"]), action: z.enum(["details", "settings", "none"]).default("details") });
type ItemValue = z.output<typeof item>;
// Activity and today's counts sit at the left end, where-you-are facts (host, listening ports) at the right, so the bar spans the
// window like a status bar instead of stacking at one end.
const LEFT_ITEMS: readonly StatusItem[] = ["usage", "focus", "branch", "changes", "tokensToday"];
export const defaultGroup = (id: StatusItem): "left" | "right" => (LEFT_ITEMS.includes(id) ? "left" : "right");
const defaultItem = (id: StatusItem): ItemValue => ({ id, visible: id !== "memory" && id !== "cliUpdates", group: defaultGroup(id), action: "details" });
// Before both ends were used, every item but Usage sat at the right end. A list still in that shape was never arranged by
// hand, so it takes the two-ended layout; any other arrangement is the user's and stays.
const spreadUnarranged = (items: ItemValue[]) => (items.every((value) => value.group === (value.id === "usage" ? "left" : "right")) ? items.map((value) => ({ ...value, group: defaultGroup(value.id) })) : items);
// A list saved before an item existed gets that item at its end, so older saved settings keep working.
const withEveryItem = (items: ItemValue[]) => [...items, ...STATUS_ITEMS.filter((id) => !items.some((value) => value.id === id)).map(defaultItem)];
export const statusBarSchema = z.object({
  // On unless this device saved it off: a saved document always holds its own value.
  enabled: z.boolean().default(true),
  height: z.union([z.literal(24), z.literal(28), z.literal(32)]).default(28),
  textSize: z.union([z.literal(11), z.literal(12), z.literal(13)]).default(12),
  iconSize: z.union([z.literal(12), z.literal(14), z.literal(16)]).default(12),
  gap: z.union([z.literal(4), z.literal(8), z.literal(12), z.literal(16)]).default(8),
  padding: z.union([z.literal(4), z.literal(8), z.literal(12), z.literal(16)]).default(8),
  display: z.enum(["both", "icons", "labels"]).default("both"),
  separator: z.enum(["none", "line", "dot"]).default("none"),
  border: z.boolean().default(true),
  // The bar always takes Paseo's sidebar colour, so it reads as one surface with the sidebar beside it. Earlier versions
  // stored a page or raised colour choice; any stored value now reads as the sidebar colour.
  background: z.unknown().transform((): "sidebar" => "sidebar").default("sidebar"),
  muted: z.boolean().default(false),
  precision: z.union([z.literal(0), z.literal(1)]).default(0),
  refreshSeconds: z.union([z.literal(30), z.literal(60), z.literal(300)]).default(60),
  unavailable: z.enum(["show", "hide"]).default("show"),
  items: z.array(item).min(1).refine((items) => new Set(items.map((value) => value.id)).size === items.length, "Each status item must appear exactly once").transform((items) => trioInOrder(spreadUnarranged(withEveryItem(items)))).default(STATUS_ITEMS.map(defaultItem)),
});
export const statusBarSettings = defineSettings({ id: "status-bar", scope: "device", version: 1, schema: statusBarSchema });
export type StatusBarSettings = z.output<typeof statusBarSchema>;
export const STATUS_DEFAULTS = statusBarSchema.parse({});
export function moveStatusItem(items: StatusBarSettings["items"], id: StatusItem, offset: -1 | 1) {
  const next = [...items], index = next.findIndex((value) => value.id === id), target = index + offset;
  if (index >= 0 && target >= 0 && target < next.length) [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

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
