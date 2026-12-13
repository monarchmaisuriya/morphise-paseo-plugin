import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { viewStateSettings } from "./view-state";

export const STATUS_SECTIONS = ["awaiting", "ongoing", "completed"] as const;
export type StatusSection = typeof STATUS_SECTIONS[number];
export const STATUS_SECTION_TITLES: Record<StatusSection, string> = { awaiting: "Awaiting", ongoing: "Ongoing", completed: "Completed" };
const sectionOptions = z.object({
  groupBy: z.enum(["project", "label", "status", "activity", "custom", "none"]).nullable().default(null),
  orderBy: z.enum(["status", "activity", "name", "created", "statusChanged", "changes"]).nullable().default(null),
  filters: viewStateSettings.schema.pick({ focusTab: true, focusSelected: true, statusFilter: true, hideDone: true, projectFilter: true, changedOnly: true, pinnedOnly: true }).nullable().default(null),
}).prefault({});
// On this device: the sidebar's design (Status sections, or Classic's toolbar and groups) and the order of the three status
// sections, which the user drags by their headers. How each design looks is fixed: the Status design has sticky headers and a
// summary beside each count, and the list's scrollbar shows in Classic only. The sections after the main list are in the order
// below.
export const bottomSectionSettings = defineSettings({ id: "sidebar-bottom-sections", scope: "device", version: 1, schema: z.object({
  design: z.enum(["classic", "status"]).default("status"),
  statusOrder: z.array(z.enum(STATUS_SECTIONS)).length(3).refine((items) => new Set(items).size === 3, "Choose each status group once").default([...STATUS_SECTIONS]),
}) });
export const SIDEBAR_DESIGN = { stickyHeaders: true, headerDetails: true } as const;
export const SIDEBAR_PANEL_ORDER: readonly string[] = ["main", "reminders", "bots", "quick-chats", "steps"];
const sectionSettings = (id: StatusSection) => defineSettings({ id: `sidebar-section-${id}`, scope: "device", version: 1, schema: z.object({ options: sectionOptions }) });
export const statusSectionSettings = { awaiting: sectionSettings("awaiting"), ongoing: sectionSettings("ongoing"), completed: sectionSettings("completed") };

/** Sections a compact (phone-sized) sidebar leaves out: the chat list already fills a small screen, and both have their own pages. */
export const WIDE_ONLY_BOTTOM_SECTIONS: readonly string[] = ["quick-chats", "bots"];

/** The sidebar's sections in order; sections other plugins add (Botwise) follow. The arguments are kept for callers. */
export function sidebarPanelOrder(_saved?: readonly string[] | null, _legacy?: readonly string[], external: readonly string[] = []) {
  return [...new Set([...SIDEBAR_PANEL_ORDER, ...external])];
}

// Paseo 0.21's phone sidebar floats its controls (Search, Settings, More, New workspace) over the bottom of the sidebar:
// 48px tall (FLOATING_CONTROL_SIZE) a 12px gap (FLOATING_GAP) above the bottom safe area. It tells only its own list how
// much room to leave, so on compact layouts Morphise's view keeps that room itself. Plugins cannot read the safe area.
export const FLOATING_CONTROLS_HEIGHT = 48;
export const FLOATING_CONTROLS_GAP = 12;

/** The space at the bottom of Morphise's sidebar view: clear of Paseo's floating controls on compact layouts. */
export const sidebarBottomSpace = (compact: boolean) => (compact ? FLOATING_CONTROLS_GAP + FLOATING_CONTROLS_HEIGHT + FLOATING_CONTROLS_GAP : 8);
