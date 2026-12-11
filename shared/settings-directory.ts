export const SETTINGS_DIRECTORY = [
  { id: "status-bar", title: "Status bar", scope: "Device: global bottom bar appearance, readings and order", topics: "bottom footer usage quota running waiting workspaces connection customise" },
  { id: "layouts", title: "Layouts", scope: "Host: named profiles shared by connected apps", topics: "profile presets switch layouts" },
  { id: "general", title: "General", scope: "Mixed: profile features, host services and this-device Workbench choices", topics: "workbench activity tasks updates startup" },
  { id: "connections", title: "Connections", scope: "Daemon: Jira credentials in a private file; GitHub uses gh login", topics: "tasks github jira api token account connect" },
  { id: "sidebar", title: "Sidebar", scope: "Mixed: profile layout; row appearance, focus tabs and filters on this device", topics: "sidebar groups sort filter nesting status rows branch lines tabs all active asking unread" },
  { id: "agents", title: "Agents", scope: "Host configuration with this-device list/display choices", topics: "agents board cards fields conversation search notifications subagents finished stuck browser check ui" },
  { id: "chat", title: "Chat", scope: "Mixed: profile chat presentation and host stats/tools", topics: "steps notes stats folding tools" },
  { id: "messages", title: "Messages", scope: "Profile: shared with apps using this profile", topics: "selection quotes commands run output pictures tables link icons icon style favicon logo file type" },
  { id: "pages", title: "Pages", scope: "Profile choices with host browser installation controls", topics: "html pages diagrams browser render links open in paseo system default" },
  { id: "look", title: "Look", scope: "Profile: shared appearance; native host settings remain separate", topics: "theme colors sidebar status indicators size alignment rotation fonts loader spinner animation white ring bars pulse bounce restyle" },
  { id: "buttons", title: "Buttons", scope: "Profile: shared controls and actions", topics: "header composer footer buttons" },
  { id: "commands", title: "Commands", scope: "Profile: shared slash commands and workspace presets", topics: "slash command center shortcuts presets" },
  { id: "prompts", title: "Prompts", scope: "Host document: saved prompts shared across layouts", topics: "saved prompts templates" },
  { id: "profile", title: "Advanced", scope: "Host document: complete profiles and prompts; excludes device records", topics: "advanced json validation profile errors" },
  { id: "quick-chat", title: "Quick Chat", scope: "Mixed: host availability; model memory, appearance and sidebar list on this device", topics: "quick chat remember model forget scratch privacy sidebar show more count recent recency last active 24h 48h 7d 30d" },
  { id: "auto-fix", title: "Auto-fix", scope: "Host: PR watching preferences; enabling remains per agent", topics: "autofix auto fix pull request ci reviews comments conflicts polling attempts notifications" },
  { id: "new-workspace-defaults", title: "New workspace", scope: "Host: each project's starting checkout mode and base", topics: "new workspace defaults worktree project directory base branch primary main isolation reset" },
  { id: "add-project", title: "Add project", scope: "Device: Morphise's Add project dialog; host: independent projects", topics: "add project dialog open folder clone new folder independent project multi repo repository repositories worktree task folder git url orca" },
  { id: "branch-cleanup", title: "Branch cleanup", scope: "Host: explicit local Git branch deletion", topics: "git branch plus cleanup stale merged unpushed delete worktree" },
] as const;

/**
 * The tabs Paseo shows for Morphise, in order, and the pages each holds. A tab with several pages switches between them at
 * its top. Every page id stays openable: opening a page opens its tab on that page.
 */
export const SETTINGS_TABS = [
  { id: "general", title: "General", icon: "SlidersHorizontal", pages: ["general", "layouts", "connections", "new-workspace-defaults", "add-project", "branch-cleanup", "profile"] },
  { id: "sidebar", title: "Sidebar", icon: "PanelLeft", pages: ["sidebar", "status-bar"] },
  { id: "chat", title: "Chat", icon: "MessageSquare", pages: ["chat", "messages", "pages", "quick-chat"] },
  { id: "agents", title: "Agents", icon: "SquareKanban", pages: ["agents", "auto-fix"] },
  { id: "look", title: "Look", icon: "Palette", pages: ["look"] },
  { id: "controls", title: "Controls", icon: "MousePointerClick", pages: ["buttons", "commands", "prompts"] },
] as const;

export type SettingsPageId = (typeof SETTINGS_DIRECTORY)[number]["id"];

export function tabOfPage(pageId: string) {
  return SETTINGS_TABS.find((tab) => (tab.pages as readonly string[]).includes(pageId)) ?? null;
}

/** Where a page sits, as a reader finds it: "Sidebar › Status bar", or just "Look" for a tab's only page. */
export function pagePath(pageId: string) {
  const tab = tabOfPage(pageId);
  const page = SETTINGS_DIRECTORY.find((entry) => entry.id === pageId);
  if (!tab || !page) return null;
  return tab.pages.length === 1 ? tab.title : `${tab.title} › ${page.title}`;
}

export function findSettings(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return SETTINGS_DIRECTORY.filter((value) => terms.every((term) => `${value.title} ${value.topics} ${value.scope}`.toLowerCase().includes(term)));
}
