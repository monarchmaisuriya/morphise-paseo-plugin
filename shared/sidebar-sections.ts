import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const DEFAULT_BOTTOM_SECTIONS = ["reminders", "quick-chats", "bots", "steps"];
export const BOTTOM_SECTION_TITLES: Readonly<Record<string, string>> = { "quick-chats": "Quick Chats", bots: "Bots", reminders: "Reminders", steps: "Steps" };
export const bottomSectionSettings = defineSettings({ id: "sidebar-bottom-sections", scope: "device", version: 1, schema: z.object({
  order: z.array(z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/)).max(100).refine((items) => new Set(items).size === items.length, "Choose each section once").default(DEFAULT_BOTTOM_SECTIONS),
}) });

/** Sections a compact (phone-sized) sidebar leaves out: the chat list already fills a small screen, and both have their own pages. */
export const WIDE_ONLY_BOTTOM_SECTIONS: readonly string[] = ["quick-chats", "bots"];

/** Reminders is always the first bottom section: a due reminder must not sit below a long list of chats. */
export const PINNED_BOTTOM_SECTION = "reminders";

export function bottomSectionOrder(saved: readonly string[], available: readonly string[] = DEFAULT_BOTTOM_SECTIONS) {
  const wanted = new Set(available);
  const order = [...new Set([...saved.filter((id) => wanted.has(id)), ...available])];
  return order.includes(PINNED_BOTTOM_SECTION) ? [PINNED_BOTTOM_SECTION, ...order.filter((id) => id !== PINNED_BOTTOM_SECTION)] : order;
}

export function moveBottomSection(order: readonly string[], id: string, by: -1 | 1) {
  const index = order.indexOf(id), target = index + by;
  if (index < 0 || target < 0 || target >= order.length || id === PINNED_BOTTOM_SECTION || order[target] === PINNED_BOTTOM_SECTION) return [...order];
  const next = [...order];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
