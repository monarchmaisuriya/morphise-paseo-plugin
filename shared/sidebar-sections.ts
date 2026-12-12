import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { viewStateSettings } from "./view-state";

export const DEFAULT_BOTTOM_SECTIONS = ["reminders", "quick-chats", "bots", "steps"];
export const BOTTOM_SECTION_TITLES: Readonly<Record<string, string>> = { "quick-chats": "Quick Chats", bots: "Bots", reminders: "Reminders", steps: "Steps" };
const sectionIds = z.array(z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/)).max(100).refine((items) => new Set(items).size === items.length, "Choose each section once");
export const STATUS_SECTIONS = ["awaiting", "ongoing", "completed"] as const;
export type StatusSection = typeof STATUS_SECTIONS[number];
export const STATUS_SECTION_TITLES: Record<StatusSection, string> = { awaiting: "Awaiting", ongoing: "Ongoing", completed: "Completed" };
const sectionOptions = z.object({
  groupBy: z.enum(["project", "label", "status", "activity", "custom", "none"]).nullable().default(null),
  orderBy: z.enum(["status", "activity", "name", "created", "statusChanged", "changes"]).nullable().default(null),
  filters: viewStateSettings.schema.pick({ focusTabsEnabled: true, focusTab: true, focusSelected: true, statusFilter: true, hideDone: true, projectFilter: true, changedOnly: true, pinnedOnly: true }).nullable().default(null),
}).prefault({});
export const bottomSectionSettings = defineSettings({ id: "sidebar-bottom-sections", scope: "device", version: 1, schema: z.object({
  order: z.array(z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9-]*$/)).max(100).refine((items) => new Set(items).size === items.length, "Choose each section once").default(DEFAULT_BOTTOM_SECTIONS),
  design: z.enum(["classic", "status"]).default("classic"),
  panelOrder: sectionIds.nullable().default(null),
  statusOrder: z.array(z.enum(STATUS_SECTIONS)).length(3).refine((items) => new Set(items).size === 3, "Choose each status group once").default([...STATUS_SECTIONS]),
  // The main list's scrollbar. Unset follows the design: hidden in Status, shown in Classic.
  scrollbar: z.boolean().nullable().default(null),
  // Status section headers stay at the top of the list while their rows scroll under them.
  stickyHeaders: z.boolean().default(true),
  // A short summary beside each Status section's count: why items wait, the longest run, the latest finish.
  headerDetails: z.boolean().default(true),
}) });
const sectionSettings = (id: StatusSection) => defineSettings({ id: `sidebar-section-${id}`, scope: "device", version: 1, schema: z.object({ options: sectionOptions }) });
export const statusSectionSettings = { awaiting: sectionSettings("awaiting"), ongoing: sectionSettings("ongoing"), completed: sectionSettings("completed") };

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

export function sidebarPanelOrder(saved: readonly string[] | null, legacy: readonly string[], external: readonly string[] = []) {
  return [...new Set([...(saved ?? ["main", ...bottomSectionOrder(legacy, [...DEFAULT_BOTTOM_SECTIONS, ...legacy])]), "main", ...DEFAULT_BOTTOM_SECTIONS, ...external])];
}

export function moveSidebarPanel(order: readonly string[], id: string, by: -1 | 1) {
  const index = order.indexOf(id), target = index + by;
  const next = [...order];
  if (index < 0 || target < 0 || target >= order.length) return next;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

// Paseo 0.21's phone sidebar floats its controls (Search, Settings, More, New workspace) over the bottom of the sidebar:
// 48px tall (FLOATING_CONTROL_SIZE) a 12px gap (FLOATING_GAP) above the bottom safe area. It tells only its own list how
// much room to leave, so on compact layouts Morphise's view keeps that room itself. Plugins cannot read the safe area.
export const FLOATING_CONTROLS_HEIGHT = 48;
export const FLOATING_CONTROLS_GAP = 12;

/** The space at the bottom of Morphise's sidebar view: clear of Paseo's floating controls on compact layouts. */
export const sidebarBottomSpace = (compact: boolean) => (compact ? FLOATING_CONTROLS_GAP + FLOATING_CONTROLS_HEIGHT + FLOATING_CONTROLS_GAP : 8);
