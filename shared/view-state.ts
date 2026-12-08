import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { INDICATORS } from "./profile";
import { radius } from "./design/tokens";
import { focusTabsSchema } from "./sidebar-focus";

// Sidebar appearance and focus tabs on this device; device settings live in the app, not the daemon.
export const viewStateSettings = defineSettings({
  id: "view-state",
  scope: "device",
  version: 1,
  schema: z.object({
    collapsed: z.array(z.string().max(300)).max(500).default([]),
    // Legacy filters stay readable for older clients; focus tabs replace them in the current sidebar.
    statusFilter: z.array(z.enum(INDICATORS)).max(INDICATORS.length).default([]),
    focusTabsEnabled: z.boolean().default(true),
    focusTabCounts: z.boolean().default(true),
    focusTab: z.enum(["all", "active", "asking"]).default("all"),
    // Absent retains an older client's single choice; an empty selection means All.
    focusSelected: z.array(z.enum(["active", "asking"])).max(2).refine((values) => new Set(values).size === values.length, "Choose each group once").optional(),
    focusTabs: focusTabsSchema,
    // Project keys to show; none means every project.
    projectFilter: z.array(z.string().max(300)).max(200).default([]),
    hideDone: z.boolean().default(false),
    changedOnly: z.boolean().default(false),
    pinnedOnly: z.boolean().default(false),
    // Paseo's "Show background": background workspaces are hidden unless this is on.
    showBackground: z.boolean().default(false),
    recentActivityOnly: z.boolean().default(false),
    recentActivityHours: z.union([z.literal(6), z.literal(12), z.literal(24), z.literal(48), z.literal(72), z.literal(168)]).catch(24).default(24),
    // The look on this screen (from Project Groups' appearance settings). No text size means the row height's own.
    textSize: z.int().min(11).max(15).nullable().default(null),
    groupSpacing: z.enum(["none", "small", "medium", "large", "xlarge"]).default("medium"),
    indent: z.enum(["narrow", "normal", "wide"]).default("normal"),
    boldGroupNames: z.boolean().default(false),
    showProjectIcons: z.boolean().default(true),
    // Public GitHub owner avatars for projects with no folder icon. Off by default: on, the daemon asks github.com.
    showGitHubAvatars: z.boolean().default(false),
    // Done workspaces that are not open draw their title in the muted colour, so active ones stand out.
    muteInactive: z.boolean().default(false),
    mutedRowOpacity: z.int().min(25).max(100).default(75),
    // The lines that hang chats and sub-agents off their workspace, and whether the last one's corner is rounded or square.
    branchLines: z.boolean().default(true),
    branchCorners: z.enum(["rounded", "square"]).default("rounded"),
    // Legacy device preference retained for reading older records; sidebar status settings now own every row mark.
    branchMark: z.enum(["dashed", "dot"]).default("dashed"),
    // Morphise's sidebar view has been on screen on this device. Paseo tells plugins nothing about which sidebar view it
    // shows, and a plugin reload forgets what this session saw, so Settings' "still showing its own sidebar" note reads this.
    viewShown: z.boolean().default(false),
  }),
});

export type ViewState = z.infer<typeof viewStateSettings.schema>;

const GROUP_GAP = { none: 0, small: 6, medium: 14, large: 20, xlarge: 28 } as const;
const ROW_PAD = { narrow: 4, normal: 8, wide: 16 } as const;

// The sidebar view's sizes from this device's look and the layout's row height ("density"); touch screens keep rows
// tall enough for a finger. The defaults give the sidebar as it was before these settings. `childHeight`: the rows that
// hang off a workspace (chats, sub-agents), 8 shorter than its own row so the tree reads tight; 40 on touch screens.
export function sidebarLook(look: ViewState, density: "compact" | "comfortable" | "spacious", touch: boolean) {
  const height = touch ? 44 : density === "compact" ? 36 : density === "comfortable" ? 40 : 44;
  return {
    height,
    childHeight: touch ? 40 : height - 8,
    textSize: look.textSize ?? (density === "compact" ? 13 : 14),
    groupGap: GROUP_GAP[look.groupSpacing],
    rowPad: ROW_PAD[look.indent],
    boldGroups: look.boldGroupNames,
    projectIcons: look.showProjectIcons,
    githubAvatars: look.showProjectIcons && look.showGitHubAvatars,
    muteInactive: look.muteInactive,
    mutedRowOpacity: look.mutedRowOpacity / 100,
    branchLines: look.branchLines,
    branchRadius: look.branchCorners === "square" ? 0 : radius.md,
    branchMark: look.branchMark,
  };
}
