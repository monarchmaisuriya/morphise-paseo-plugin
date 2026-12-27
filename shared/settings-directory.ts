export const SETTINGS_DIRECTORY = [
  { id: "status-bar", title: "Status bar", scope: "Device: the bottom bar on or off", topics: "bottom footer usage quota ports branch connection" },
  { id: "general", title: "General", scope: "Mixed: profile features and host services", topics: "workbench activity steps card updates startup" },
  { id: "connections", title: "Connections", scope: "Daemon: Jira credentials in a private file; GitHub uses gh login", topics: "tasks github jira api token account connect" },
  { id: "sidebar", title: "Sidebar", scope: "Mixed: profile grouping and sorting; sections and muting on this device", topics: "sidebar design classic status app rail minimal bordered groups sort filter your groups mute reminders archive bots quick chats show hide section order" },
  { id: "agents", title: "Agents", scope: "Host configuration", topics: "agents notifications subagents finished stuck browser check ui artifacts provider versions" },
  { id: "chat", title: "Chat", scope: "Mixed: profile chat rows and host stats/tools", topics: "chat rows recap stats show in paseo activities helper look colour color motion animation swarm" },
  { id: "messages", title: "Messages", scope: "Profile: shared with apps using this profile", topics: "selection quotes commands run output pictures tables link icons hover previews restyle" },
  { id: "pages", title: "Pages", scope: "Profile choices with host browser installation controls", topics: "html pages browser render" },
  { id: "buttons", title: "Buttons", scope: "Profile: shared controls and actions", topics: "header composer footer buttons" },
  { id: "commands", title: "Commands", scope: "Profile: shared slash commands and workspace presets", topics: "slash command center shortcuts presets" },
  { id: "prompts", title: "Prompts", scope: "Host document: saved prompts shared across layouts", topics: "saved prompts templates" },
  { id: "quick-chat", title: "Quick Chat", scope: "Mixed: host availability; model memory and sidebar list on this device", topics: "quick chat remember model forget scratch privacy sidebar" },
  { id: "auto-fix", title: "Auto-fix", scope: "Host: PR watching preferences; enabling remains per agent", topics: "autofix auto fix pull request detection" },
  { id: "new-workspace-defaults", title: "New workspace", scope: "Host: each project's starting checkout mode and base", topics: "new workspace defaults worktree project directory base branch primary main isolation reset" },
  { id: "add-project", title: "Add project", scope: "Device: Morphise's Add project dialog; host: independent projects", topics: "add project dialog open folder clone new folder independent project multi repo repository repositories worktree task folder git url orca" },
  { id: "islands", title: "Islands", scope: "Device: the floating layout and the New workspace dialog", topics: "floating islands layout rounded panels spacing custom gap new workspace dialog popup command center theme night day" },
  { id: "branch-cleanup", title: "Branch cleanup", scope: "Host: explicit local Git branch deletion", topics: "git branch plus cleanup stale merged unpushed delete worktree" },
  { id: "machine-cleaner", title: "Cleaner", scope: "Host: what Cleaner scans and protects", topics: "disk space cleanup cache caches orphaned worktrees broken workspaces plugin leftovers logs backups large files excluded paths" },
] as const;

/**
 * The tabs Paseo shows for Morphise, in order, and the pages each holds. A tab with several pages switches between them at
 * its top. Every page id stays openable: opening a page opens its tab on that page.
 */
export const SETTINGS_TABS = [
  { id: "general", title: "General", icon: "SlidersHorizontal", pages: ["general", "connections", "new-workspace-defaults", "add-project", "islands", "branch-cleanup", "machine-cleaner"] },
  { id: "sidebar", title: "Sidebar", icon: "PanelLeft", pages: ["sidebar", "status-bar"] },
  { id: "chat", title: "Chat", icon: "MessageSquare", pages: ["chat", "messages", "pages", "quick-chat"] },
  { id: "agents", title: "Agents", icon: "SquareKanban", pages: ["agents", "auto-fix"] },
  { id: "controls", title: "Controls", icon: "MousePointerClick", pages: ["buttons", "commands", "prompts"] },
] as const;

export type SettingsPageId = (typeof SETTINGS_DIRECTORY)[number]["id"];

export function tabOfPage(pageId: string) {
  return SETTINGS_TABS.find((tab) => (tab.pages as readonly string[]).includes(pageId)) ?? null;
}

/** Where a page sits, as a reader finds it: "Sidebar › Status bar", or just the tab's title for a tab's only page. */
export function pagePath(pageId: string) {
  const tab = tabOfPage(pageId);
  const page = SETTINGS_DIRECTORY.find((entry) => entry.id === pageId);
  if (!tab || !page) return null;
  return (tab.pages as readonly string[]).length === 1 ? tab.title : `${tab.title} › ${page.title}`;
}

export function findSettings(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return SETTINGS_DIRECTORY.filter((value) => terms.every((term) => `${value.title} ${value.topics} ${value.scope}`.toLowerCase().includes(term)));
}
