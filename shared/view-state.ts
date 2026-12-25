import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { INDICATORS } from "./profile";

// Sidebar appearance and focus tabs on this device; device settings live in the app, not the daemon.
export const viewStateSettings = defineSettings({
  id: "view-state",
  scope: "device",
  version: 1,
  schema: z.object({
    collapsed: z.array(z.string().max(300)).max(500).default([]),
    // Legacy filters stay readable for older clients; focus tabs replace them in the current sidebar.
    statusFilter: z.array(z.enum(INDICATORS)).max(INDICATORS.length).default([]),
    focusTab: z.enum(["all", "active", "asking"]).default("all"),
    // Absent retains an older client's single choice; an empty selection means All.
    focusSelected: z.array(z.enum(["active", "asking"])).max(2).refine((values) => new Set(values).size === values.length, "Choose each group once").optional(),
    // Project keys to show; none means every project.
    projectFilter: z.array(z.string().max(300)).max(200).default([]),
    hideDone: z.boolean().default(false),
    changedOnly: z.boolean().default(false),
    pinnedOnly: z.boolean().default(false),
    // Paseo's "Show background": background workspaces are hidden unless this is on.
    showBackground: z.boolean().default(false),
    // Done workspaces that are not open draw their title in the muted colour, so active ones stand out.
    muteInactive: z.boolean().default(true),
    // Muted rows also lose their colour (web and desktop only; native rows only fade).
    mutedMonochrome: z.boolean().default(true),
    // Morphise's sidebar view has been on screen on this device. Paseo tells plugins nothing about which sidebar view it
    // shows, and a plugin reload forgets what this session saw, so Settings' "still showing its own sidebar" note reads this.
    viewShown: z.boolean().default(false),
  }),
});

export type ViewState = z.infer<typeof viewStateSettings.schema>;

// The sidebar view's sizes and look are fixed; only muting inactive rows, and whether muted rows go monochrome, are this
// device's choice. Touch screens keep rows
// tall enough for a finger. `childHeight`: the rows that hang off a workspace (chats, sub-agents), 8 shorter than its own
// row so the tree reads tight; 40 on touch screens. Older rows saved a text size, spacing and the like; they are ignored.
export function sidebarLook(look: Pick<ViewState, "muteInactive" | "mutedMonochrome">, touch: boolean) {
  const height = 44;
  return {
    height,
    childHeight: touch ? 40 : height - 8,
    textSize: 14,
    groupGap: 14,
    rowPad: 8,
    boldGroups: true,
    projectIcons: true,
    githubAvatars: true,
    muteInactive: look.muteInactive,
    mutedRowOpacity: 0.75,
    mutedMonochrome: look.mutedMonochrome,
    branchLines: false,
    branchRadius: 0,
    branchMark: "dot" as const,
  };
}

// Older rows fold under each group's Show more once they have had no activity for a week.
export const RECENT_ACTIVITY_HOURS = 168;
