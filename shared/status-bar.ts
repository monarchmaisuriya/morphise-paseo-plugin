import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const STATUS_ITEMS = ["usage", "running", "waiting", "workspaces", "connection", "memory", "cliUpdates"] as const;
export type StatusItem = typeof STATUS_ITEMS[number];
export const STATUS_LABELS: Record<StatusItem, string> = { usage: "Provider usage", running: "Running agents", waiting: "Waiting agents", workspaces: "Workspaces", connection: "Connection", memory: "Application memory", cliUpdates: "CLI updates" };
const item = z.object({ id: z.enum(STATUS_ITEMS), visible: z.boolean(), group: z.enum(["left", "centre", "right"]), action: z.enum(["details", "settings", "none"]).default("details") });
export const statusBarSchema = z.object({
  enabled: z.boolean().default(false),
  height: z.union([z.literal(24), z.literal(28), z.literal(32)]).default(28),
  textSize: z.union([z.literal(11), z.literal(12), z.literal(13)]).default(12),
  iconSize: z.union([z.literal(12), z.literal(14), z.literal(16)]).default(14),
  gap: z.union([z.literal(4), z.literal(8), z.literal(12), z.literal(16)]).default(8),
  padding: z.union([z.literal(4), z.literal(8), z.literal(12), z.literal(16)]).default(8),
  display: z.enum(["both", "icons", "labels"]).default("both"),
  separator: z.enum(["none", "line", "dot"]).default("line"),
  border: z.boolean().default(true),
  background: z.enum(["surface0", "surface1", "surface2"]).default("surface1"),
  muted: z.boolean().default(false),
  precision: z.union([z.literal(0), z.literal(1)]).default(0),
  refreshSeconds: z.union([z.literal(30), z.literal(60), z.literal(300)]).default(60),
  unavailable: z.enum(["show", "hide"]).default("show"),
  items: z.array(item).length(STATUS_ITEMS.length).refine((items) => new Set(items.map((value) => value.id)).size === STATUS_ITEMS.length, "Each status item must appear exactly once").default(STATUS_ITEMS.map((id) => ({ id, visible: id !== "memory" && id !== "cliUpdates", group: id === "usage" ? "left" : "right", action: "details" }))),
});
export const statusBarSettings = defineSettings({ id: "status-bar", scope: "device", version: 1, schema: statusBarSchema });
export type StatusBarSettings = z.output<typeof statusBarSchema>;
export const STATUS_DEFAULTS = statusBarSchema.parse({});
export function moveStatusItem(items: StatusBarSettings["items"], id: StatusItem, offset: -1 | 1) {
  const next = [...items], index = next.findIndex((value) => value.id === id), target = index + offset;
  if (index >= 0 && target >= 0 && target < next.length) [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
