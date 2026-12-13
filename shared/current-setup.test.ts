import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { workbenchSettings } from "../client/device-choices";
import { activitySettings } from "./activity";
import { addProjectSettings } from "./add-project";
import { agentTreeNotificationSettings } from "./agent-tree-notifications";
import { agentsBoardSettings } from "./agents-board";
import { titleSettings } from "./agent-titles";
import { autofixSettings } from "./auto-fix/settings";
import { chatLook, chatView } from "./chat-view";
import { profileSettings } from "./document";
import { inboxSettings } from "./inbox";
import { polishPrefs } from "./polish/prefs";
import { MORPHISE_THEME } from "./polish/theme";
import { groupOrderSettings } from "./project-groups";
import { quickChatPreferences, quickChatSettings } from "./quick-chat";
import { quickChatSidebarSettings } from "./quick-chat-sidebar";
import { rowShows } from "./row-meta";
import { showSettings } from "./show";
import { bottomSectionSettings, sidebarPanelOrder } from "./sidebar-sections";
import { statsSettings } from "./stats";
import { statusBarSettings } from "./status-bar";
import { stepsOptions } from "./steps";
import { viewStateSettings } from "./view-state";
import { browserCheckSettings } from "./workspace-browser";

// The owner's settings as saved on 2026-12-13 (personal values removed). Removing an option from Settings fixes it at the
// value this setup draws today, so everything these resolvers return must stay exactly as recorded here.
const saved = JSON.parse(readFileSync(join(__dirname, "fixtures/current-setup.json"), "utf8")) as { host: Record<string, unknown>; device: Record<string, unknown> };
const parse = <Value>(definition: { schema: { parse(value: unknown): Value } }, value: unknown) => definition.schema.parse(value ?? {});

function resolved(saved: { host: Record<string, unknown>; device: Record<string, unknown> }) {
  const document = parse(profileSettings, saved.host.profile) as { activeLayout: string; layouts: { id: string; profile: any }[] };
  const profile = document.layouts.find((layout) => layout.id === document.activeLayout)!.profile;
  const bottom = parse(bottomSectionSettings, saved.device["sidebar-bottom-sections"]) as { panelOrder?: string[] | null; order?: string[] };
  return {
    sidebarView: profile.sidebar.view,
    rowShows: rowShows(profile.sidebar.view),
    steps: stepsOptions(profile.sidebar.view.steps),
    chatLook: chatLook(profile.chat),
    chatView: chatView(profile.chat, profile.timeline?.hide ?? [], true, false),
    polish: polishPrefs(profile.chat),
    reminders: profile.reminders,
    theme: MORPHISE_THEME,
    viewState: parse(viewStateSettings, saved.device["view-state"]),
    statusBar: parse(statusBarSettings, saved.device["status-bar"]),
    bottomSections: bottom,
    panelOrder: sidebarPanelOrder(bottom.panelOrder ?? null, bottom.order ?? []),
    quickChatSidebar: parse(quickChatSidebarSettings, saved.device["quick-chat-sidebar"]),
    quickChatPreferences: parse(quickChatPreferences, saved.device["quick-chat-preferences"]),
    workbench: parse(workbenchSettings, saved.device.workbench),
    addProject: parse(addProjectSettings, saved.device["add-project"]),
    inbox: parse(inboxSettings, saved.device.inbox),
    quickChat: parse(quickChatSettings, saved.host["quick-chat"]),
    agentsBoard: parse(agentsBoardSettings, saved.host["agents-board"]),
    autofix: parse(autofixSettings, saved.host.autofix),
    agentTitles: parse(titleSettings, saved.host["agent-titles"]),
    stats: parse(statsSettings, saved.host.stats),
    showInPaseo: parse(showSettings, saved.host["show-in-paseo"]),
    activity: parse(activitySettings, saved.host.activity),
    agentTreeNotifications: parse(agentTreeNotificationSettings, saved.host["agent-tree-notifications"]),
    browserCheck: parse(browserCheckSettings, saved.host["workspace-browser-agents"]),
    groupOrder: parse(groupOrderSettings, saved.host["project-group-order"]),
  };
}

it("draws the owner's current setup exactly as recorded", () => {
  expect(resolved(saved)).toMatchSnapshot();
});

// Every resolved value a fresh install (no saved settings) draws differently from the owner's setup. Each removed option is
// fixed at the owner's value, so this list only shrinks; what remains is personal state (collapsed groups, filters).
it("draws the owner's setup on a fresh install, apart from the listed differences", () => {
  const owner = resolved(saved), fresh = resolved({ host: {}, device: {} });
  const differences: string[] = [];
  const walk = (a: unknown, b: unknown, path: string) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) walk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key);
    } else differences.push(path);
  };
  walk(owner, fresh, "");
  expect(differences.sort()).toMatchSnapshot();
});
