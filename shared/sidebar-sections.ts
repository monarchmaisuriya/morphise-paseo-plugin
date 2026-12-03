import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const DEFAULT_BOTTOM_SECTIONS = ["quick-chats", "bots", "reminders", "steps"];
export const BOTTOM_SECTION_TITLES: Readonly<Record<string, string>> = { "quick-chats": "Quick Chats", bots: "Bots", reminders: "Reminders", steps: "Steps" };
export const bottomSectionSettings = defineSettings({ id: "sidebar-bottom-sections", scope: "device", version: 1, schema: z.object({
  order: z.array(z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/)).max(100).refine((items) => new Set(items).size === items.length, "Choose each section once").default(DEFAULT_BOTTOM_SECTIONS),
}) });

export function bottomSectionOrder(saved: readonly string[], available: readonly string[] = DEFAULT_BOTTOM_SECTIONS) {
  const wanted = new Set(available);
  return [...new Set([...saved.filter((id) => wanted.has(id)), ...available])];
}

export function moveBottomSection(order: readonly string[], id: string, by: -1 | 1) {
  const index = order.indexOf(id), target = index + by;
  if (index < 0 || target < 0 || target >= order.length) return [...order];
  const next = [...order];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
