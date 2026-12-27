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
// sections, which the user drags by their headers. Auxiliary sections are ordered separately below the main list.
export const AUXILIARY_SECTIONS = ["reminders", "bots", "quick-chats", "steps"] as const;
export const AUXILIARY_SECTION_TITLES = { reminders: "Reminders", bots: "Bots", "quick-chats": "Quick Chats", steps: "Steps" } as const;
export const bottomSectionSettings = defineSettings({ id: "sidebar-bottom-sections", scope: "device", version: 1, schema: z.object({
  design: z.enum(["classic", "status"]).default("status"),
  botsVisible: z.boolean().default(true),
  panelOrder: z.array(z.enum(AUXILIARY_SECTIONS)).max(4).nullable().default(null),
  statusOrder: z.array(z.enum(STATUS_SECTIONS)).length(3).refine((items) => new Set(items).size === 3, "Choose each status group once").default([...STATUS_SECTIONS]),
}) });
export const SIDEBAR_DESIGN = { stickyHeaders: true, headerDetails: true } as const;
export const SIDEBAR_PANEL_ORDER: readonly string[] = ["main", ...AUXILIARY_SECTIONS];
const sectionSettings = (id: StatusSection) => defineSettings({ id: `sidebar-section-${id}`, scope: "device", version: 1, schema: z.object({ options: sectionOptions }) });
export const statusSectionSettings = { awaiting: sectionSettings("awaiting"), ongoing: sectionSettings("ongoing"), completed: sectionSettings("completed") };

/** Sections a compact (phone-sized) sidebar leaves out: the chat list already fills a small screen, and both have their own pages. */
export const WIDE_ONLY_BOTTOM_SECTIONS: readonly string[] = ["quick-chats", "bots"];

/** Keep the main list first and append newly available sections after saved choices. */
export function sidebarPanelOrder(saved?: readonly string[] | null, _legacy?: readonly string[], external: readonly string[] = []) {
  const known = [...SIDEBAR_PANEL_ORDER, ...external];
  return [...new Set(["main", ...(saved ?? []).filter((id) => known.includes(id)), ...known])];
}

// Paseo 0.21's phone sidebar floats its controls (Search, Settings, More, New workspace) over the bottom of the sidebar:
// 48px tall (FLOATING_CONTROL_SIZE) a 12px gap (FLOATING_GAP) above the bottom safe area. Its own list runs under them and
// leaves room at its end (floating-bar.tsx floatingBarClearance), so its last row can scroll clear. Plugins are told neither
// the safe area nor that room. In the iOS and Android apps Morphise's view does what Paseo's list does, with Paseo's sizes:
// it runs to the bottom edge and its lowest scrolling area ends with this much empty room. Compact desktop and web windows
// keep the view above the controls instead.
export const FLOATING_CONTROLS_HEIGHT = 48;
export const FLOATING_CONTROLS_GAP = 12;

/** The space below Morphise's sidebar view: none in the native apps, where the view runs under Paseo's floating controls;
 * clear of those controls in compact desktop and web windows; the usual 8px elsewhere. */
export const sidebarBottomSpace = (compact: boolean, native: boolean) => (compact ? (native ? 0 : FLOATING_CONTROLS_GAP + FLOATING_CONTROLS_HEIGHT + FLOATING_CONTROLS_GAP) : 8);

/** The empty room at the end of the view's lowest scrolling area, so its last row can scroll clear of the floating controls.
 * None on iOS, where the rows run on under the controls to the bottom edge (the controls float over them); Android keeps it. */
export const sidebarEndClearance = (compact: boolean, os: string) => (compact && os === "android" ? FLOATING_CONTROLS_GAP + FLOATING_CONTROLS_HEIGHT + FLOATING_CONTROLS_GAP : 0);
