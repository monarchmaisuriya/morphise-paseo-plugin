import { getAgentSwarmStatus, openSwarmPanel, subscribeSwarmStatus } from "./team/chrome";
import { useWorkspace, type PluginButton, type PluginButtonIconProps, type PluginClientContext, type PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { OPEN_ACTIVITIES_ON_FIRST_VISIT } from "../shared/activities-workspace";
import { SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import type { Prompt } from "../shared/document";
import { type Profile, RESERVED_SLASH_COMMANDS } from "../shared/profile";
import { QUOTE_CORNERS } from "../shared/style-sheet";
import { createComposerControl, createPresetField } from "./composer-surfaces";
import type { Directory } from "./directory";
import type { Section } from "./reconciler";
import { type ActionDeps, type ActionTarget, runAction } from "./run-action";
import { presetTitle, reminderAt, REMINDER_PRESETS } from "../shared/reminders";
import { createWorkspaceTasksPanel } from "./board/board";
import {
  createChatPopover,
  runRemindCommand,
  runTaskCommand,
  type SurfaceDeps,
} from "./task-surfaces";
import { NotesPanel } from "./notes-panel";
import { NotesPill } from "./notes-pill";
import { createPromptPicker } from "./prompt-picker";
import { createChecksPanel } from "./checks-panel";
import { createDispatchScreen, DISPATCH_ICON, DISPATCH_SCREEN_ID } from "./dispatch";
import { createWorkbenchScreen, createWorkbenchSidebarItem, WORKBENCH_SCREEN_ID, LEGACY_SCREENS } from "./workbench";
import { registerTitleCommand } from "./title-command";
import { TASKS_SCREEN_ID } from "../shared/task-navigation";
import { registerTaskNavigationActions } from "./task-navigation-actions";
import { createSidebarView } from "./sidebar-view";
import type { RowActions } from "./chat-rows";
import { registerChatRows } from "./polish/rows/register";
import { createDetailsPanel, DETAILS_PANEL_ID, detailsStore } from "./details-panel";
import { readImage, revealFile } from "../shared/files";
import { lastTurnMarkdown } from "../shared/chat-view";
import { stepsOptions, stepsRowsInChat, tasksPillCss } from "../shared/steps";
import { applyStyleSheet, desktopApp } from "./web";
import { jumpToPrompt } from "./polish/web/prompts";
import { createActivitiesPanel, createActivitiesSidebar } from "./activities-panel";
import { closeArtifactsTabs, desktopActivitiesVisits, showActivitiesFirst } from "./activities-first";
import { copyText } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect } from "react";
import { Appearance, Platform } from "react-native";
import { POLISH_DEFAULTS, type PolishSettings, type Prefs, polishPrefs } from "../shared/polish/prefs";
import { setPrefs } from "./polish/prefs";
import { setCurrentTheme } from "./polish/theme-registry";
import { extraOn } from "../shared/extras";
import registerProjectArtifacts from "./project-artifacts/register";
import registerA2ui from "./a2ui/register";
import registerFolder from "./folder/register";
import { MORPHISE_THEME, THEME_ID } from "../shared/polish/theme";
import { useValue } from "./profile-store";
import { installGlass } from "./glass/web";
import { Icon } from "./ui/kit";
import { createStatsPanel, STATS_PANEL_ID, statsReader } from "./stats/session-stats";
import { startStatsStrip } from "./stats/strip";
import { SIDEBAR_VIEW_ID, sidebarToggleItem, sidebarViewOf } from "./sidebar-view-choice";


export interface Applied {
  profile: Profile;
  // The session stats settings (Settings, Chat, Stats), from their own document.
  stats: { enabled: boolean; desktopStrip: boolean };
  // Shared by every layout.
  prompts: readonly Prompt[];
  directory: Directory;
}

type Button = Profile["header"]["buttons"][number];
type Row = Profile["sidebar"]["headerRows"][number];

function toButton(button: Button, target: ActionTarget, deps: ActionDeps): PluginButton {
  const behavior: PluginButton["behavior"] =
    "action" in button
      ? { kind: "action", onPress: () => runAction(button.action, target, deps) }
      : {
          kind: "menu",
          items: button.menu.map((entry) => ({
            kind: "item" as const,
            id: entry.id,
            title: entry.title,
            icon: entry.icon,
            behavior: { kind: "action" as const, onPress: () => runAction(entry.action, target, deps) },
          })),
        };
  return { title: button.title, icon: button.icon, label: button.label, behavior };
}

function createRows(rows: readonly Row[], deps: ActionDeps) {
  return function MorphiseRows() {
    const toast = useToast();
    return (
      <>
        {rows.map((row) => (
          <SidebarRow
            key={row.id}
            id={row.id}
            icon={row.icon}
            label={row.label}
            onPress={() =>
              void runAction(row.action, { kind: "focused" }, deps).catch((error: unknown) =>
                toast.error(error instanceof Error ? error.message : String(error)),
              )
            }
          />
        ))}
      </>
    );
  };
}

const json = (value: unknown) => JSON.stringify(value);

// Morphise's chat Command Center switches: [id, title, icon, chat.polish key, value to set].
function polishToggles(prefs: Prefs): [string, string, string, keyof PolishSettings, PolishSettings[keyof PolishSettings]][] {
  return [
    ["selection", prefs.selection === "on" ? "Chat: hide the bar over selected text" : "Chat: show the bar over selected text", "TextSelect", "selection", prefs.selection !== "on"],
    ["restyle", prefs.nativeStyle === "design" ? "Chat: leave Paseo's items as Paseo draws them" : "Chat: restyle Paseo's items", "Paintbrush", "restyle", prefs.nativeStyle !== "design"],
    ["html", prefs.html === "on" ? "Chat: stop giving new agents HTML pages" : "Chat: give new agents HTML pages", "AppWindow", "html", prefs.html !== "on"],
  ];
}

// Sets one `chat.polish` key on a chat being changed; a value that is the default is removed.
function setPolish(chat: Record<string, unknown>, key: keyof PolishSettings, value: unknown) {
  const polish = { ...((chat.polish ?? {}) as Record<string, unknown>) };
  if (value === POLISH_DEFAULTS[key]) delete polish[key];
  else polish[key] = value;
  chat.polish = Object.keys(polish).length ? polish : undefined;
}

// What Morphise's chat rows can do: read pictures and reveal files on the daemon, show details in
// the Details tab of the chat's workspace, and shorten paths to that workspace's folder.
export function createRowActions(client: PluginClientContext, tasks: Pick<SurfaceDeps, "chats" | "workspaces">): RowActions {
  const workspaceOf = async (agentId: string): Promise<string | null> => {
    const known = tasks.chats.get().get(agentId)?.workspaceId;
    if (known) return known;
    // Sub-agents are not in the chat list; ask Paseo for the agent's workspace.
    const handle = client.paseo.agents.ref(agentId);
    await handle.refresh().catch(() => null);
    return handle.workspaceId;
  };
  return {
    readImage: (path) => client.rpc(readImage, { path }),
    reveal: (path) => client.rpc(revealFile, { path }),
    async openDetails(agentId, details) {
      const workspaceId = await workspaceOf(agentId);
      if (!workspaceId) return { ok: false, reason: "this chat's workspace was not found" };
      detailsStore.set({ workspaceId, ...details, owner: client });
      client.openPanel(DETAILS_PANEL_ID, { workspaceId, agentId });
      return { ok: true };
    },
    workspaceFolder(agentId) {
      const workspaceId = tasks.chats.get().get(agentId)?.workspaceId;
      return workspaceId ? tasks.workspaces.get().get(workspaceId)?.directory ?? null : null;
    },
  };
}

export function createSections(client: PluginClientContext, deps: ActionDeps, tasks: SurfaceDeps): Section<Applied>[] {
  const rowActions = createRowActions(client, tasks);
  // A workspace's header button opens the reminder picker for its open chat.
  const ChatPopover = createChatPopover(tasks);
  // Paseo draws a workspace's header buttons once that workspace is opened, whichever sidebar view is in use, so this icon
  // is also where the workspace's right sidebar gets Activities (client/activities-first.ts).
  function RemindIcon({ workspaceId, size, color }: PluginButtonIconProps) {
    const marked = useWorkspace(workspaceId, (workspace) => workspace.metadata[OPEN_ACTIVITIES_ON_FIRST_VISIT] === true);
    useEffect(() => {
      if (marked === null || (desktopApp() && marked)) return;
      const layout = client.workspaceLayout(workspaceId);
      closeArtifactsTabs(layout).then(() => showActivitiesFirst(workspaceId, layout)).catch(reportActivitiesArrangement);
    }, [workspaceId, marked]);
    return <Icon name="AlarmClock" size={size} color={color} />;
  }
  function reportActivitiesArrangement(error: unknown) {
    console.error("[morphise] Activities could not be put first in the sidebar", error);
  }
  function OpenNewWorkspaceActivities({ active, layout }: PluginSidebarViewProps) {
    const workspace = active.workspace;
    const hostId = useValue(tasks.taskHost);
    const marked = useWorkspace(workspace ?? "", (item) => item.metadata[OPEN_ACTIVITIES_ON_FIRST_VISIT] === true);
    useLayoutEffect(() => {
      if (!desktopApp() || layout.compact || !workspace || workspace.hostId !== hostId || !marked) return;
      const workspaceLayout = client.workspaceLayout(workspace.id);
      let shown = true;
      void showActivitiesFirst(workspace.key, workspaceLayout, desktopActivitiesVisits, () => shown).catch(reportActivitiesArrangement);
      return () => { shown = false; };
    }, [workspace?.key, layout.compact, marked, hostId]);
    return null;
  }
  const remindButton: PluginButton = { title: "Remind me", icon: RemindIcon, behavior: { kind: "popover", Content: ChatPopover } };
  return [
    {
      // Project artifacts (client/project-artifacts, MIT, see NOTICE.md), while its switch in Settings is on.
      name: "extras.artifacts",
      key: ({ profile }) => String(extraOn(profile.chat, "artifacts")),
      register({ profile }, track) {
        if (extraOn(profile.chat, "artifacts")) track(registerProjectArtifacts(client));
      },
    },
    {
      // Folder's file explorer (client/folder and server/folder, MIT, see NOTICE.md), while its switch in Settings is on.
      name: "extras.folder",
      key: ({ profile }) => String(extraOn(profile.chat, "folder")),
      register({ profile }, track) {
        if (extraOn(profile.chat, "folder")) track(registerFolder(client));
      },
    },
    {
      // Notes pill above each chat's message box (client/notes-pill.tsx); Paseo mounts it for every visible agent tab.
      name: "extras.notes",
      key: ({ profile }) => String(extraOn(profile.chat, "notes")),
      register({ profile }, track) {
        if (extraOn(profile.chat, "notes")) track(client.addComposerPillItem({ id: "notes", title: "Notes", Component: NotesPill }));
      },
    },
    {
      // Agent UI cards (client/a2ui, Apache-2.0, see NOTICE.md). The cards stay drawable while the switch is off, so earlier
      // chats still read; the switch decides whether new agents get the a2ui_render tool (server/a2ui).
      name: "extras.a2ui",
      key: () => "always",
      register(_input, track) {
        track(registerA2ui(client));
      },
    },
    {
      // Morphise's one theme in Paseo's Appearance list. The Glass choice adds its styling (client/glass) on web and desktop.
      name: "theme",
      key: ({ profile }) => polishPrefs(profile.chat).theme,
      register({ profile }, track) {
        const prefs = polishPrefs(profile.chat);
        // Paseo takes a theme's name, appearance and colours; the sidebar colour is painted by Morphise.
        track(client.addTheme({ id: THEME_ID, name: MORPHISE_THEME.name, appearance: MORPHISE_THEME.appearance, colors: MORPHISE_THEME.colors }));
        setCurrentTheme(MORPHISE_THEME, prefs.syntax);
        if (prefs.theme === "glass") track(installGlass());
      },
    },
    {
      name: "sidebar.headerRows",
      key: ({ profile }) => json(profile.sidebar.headerRows),
      register({ profile }, track) {
        const rows = profile.sidebar.headerRows;
        if (rows.length) track(client.addSidebarHeaderItem({ id: "header-rows", title: "Morphise rows", Component: createRows(rows, deps) }));
      },
    },
    {
      name: "sidebar.footerRows",
      key: ({ profile }) => json(profile.sidebar.footerRows),
      register({ profile }, track) {
        const rows = profile.sidebar.footerRows;
        if (rows.length) track(client.addSidebarFooterItem({ id: "footer-rows", title: "Morphise rows", Component: createRows(rows, deps) }));
      },
    },
    {
      name: "sidebar.view",
      key: ({ profile }) => json(profile.sidebar.view),
      register({ profile }, track) {
        const { sidebar } = profile;
        if (!sidebar.view.enabled) return;
        const Sidebar = createSidebarView(sidebar.view, tasks);
        track(
          client.addSidebarView({
            id: SIDEBAR_VIEW_ID,
            title: "Morphise",
            description: "Workspaces laid out by your Morphise profile",
            Component: (props) => <><OpenNewWorkspaceActivities {...props} /><Sidebar {...props} /></>,
          }),
        );
        // Paseo 0.21 and later let a plugin switch between its sidebar view and Paseo's own.
        const control = sidebarViewOf(client);
        if (control) track(client.addCommandCenterItem(sidebarToggleItem(control)));
      },
    },
    {
      // The ported chat code reads its preferences and theme from these stores (one owner:
      // the profile); each part follows them through subscribePrefs / subscribeTheme.
      name: "chat.polish",
      key: ({ profile }) => json(profile.chat ?? null),
      register({ profile }) {
        const prefs = polishPrefs(profile.chat);
        setPrefs(prefs);
      },
    },
    {
      // Every chat row Morphise redraws, from one owner: Morphise's rows for tool calls, thoughts, merged steps, plans,
      // todo updates and notices (on unless chat rows are off), and the steps card's progress rows. One transformer per
      // row type, so two rules never compete for the same row. Prompts and replies are never redrawn, so Paseo's Fork
      // and Copy on them always stay.
      name: "chat.timeline",
      key: ({ profile }) => json([profile.chat, profile.sidebar.view.stepsCard, profile.sidebar.view.steps]),
      register({ profile }, track) {
        const steps = stepsOptions(profile.sidebar.view.steps);
        const stepsInChat = profile.sidebar.view.stepsCard !== false && stepsRowsInChat(steps.position);
        track(registerChatRows(client, rowActions, { chat: profile.chat, hidden: [], stepsInChat }));
      },
    },
    {
      // While the plan shows in Activities, Paseo's own tasks pill above the composer repeats it.
      name: "chat.tasksPill",
      key: ({ profile }) => json([profile.sidebar.view.stepsCard, profile.sidebar.view.steps]),
      register({ profile }, track) {
        track(applyStyleSheet(tasksPillCss(stepsOptions(profile.sidebar.view.steps).position, profile.sidebar.view.stepsCard !== false)));
      },
    },
    {
      // Paseo's own quotes in prompts and replies, with rounded corners (not redrawn).
      name: "chat.web",
      key: ({ profile }) => json(profile.chat?.enabled === false),
      register({ profile }, track) {
        if (profile.chat?.enabled !== false) track(applyStyleSheet(QUOTE_CORNERS));
      },
    },
    {
      name: "chat.commands",
      key: ({ profile }) => json(profile.chat ?? null),
      register({ profile }, track) {
        const chat = profile.chat ?? {};
        const items = [
          { id: "morphise-chat-switch", title: chat.enabled === false ? "Chat: let Morphise draw chat rows" : "Chat: show every row as Paseo draws it", icon: "MessageSquare", keywords: ["chat", "rows", "off", "on", "paseo"], run: () => tasks.updateChat((value) => void (value.enabled = chat.enabled === false ? undefined : false)) },
          // Morphise's chat switches, each naming what selecting it does.
          ...polishToggles(polishPrefs(chat)).map(([id, title, icon, key, value]) => ({ id: `morphise-polish-${id}`, title, icon, keywords: ["chat", "polish", "toggle"], run: () => tasks.updateChat((next) => setPolish(next, key, value)) })),
        ];
        for (const item of items) track(client.addCommandCenterItem({ id: item.id, title: item.title, icon: item.icon, keywords: item.keywords, context: "global", onSelect: item.run }));
        // Web only: Paseo's page holds the prompts, so these move through it.
        if (Platform.OS === "web") {
          for (const direction of ["previous", "next"] as const) {
            track(
              client.addCommandCenterItem({
                id: `morphise-prompt-${direction}`,
                title: direction === "previous" ? "Chat: go to the previous prompt" : "Chat: go to the next prompt",
                icon: direction === "previous" ? "ArrowUp" : "ArrowDown",
                keywords: ["chat", "prompt", "jump", "scroll", direction],
                context: "agent",
                // Also pages through prompts Paseo's list has not drawn yet (⌥⌘↑ and ⌥⌘↓ do the same).
                onSelect: () => jumpToPrompt(direction === "previous" ? -1 : 1),
              }),
            );
          }
        }
      },
    },
    {
      name: "tasks.surfaces",
      key: () => "always",
      register(_input, track) {
        track(client.addScreen({ id: WORKBENCH_SCREEN_ID, title: "Workbench", Component: createWorkbenchScreen(tasks) }));
        // Tasks is a Workbench tab; its own screen and earlier versions' Tasks and Inbox screens open the Workbench on it, so
        // links and open tabs from them still work.
        track(client.addScreen({ id: TASKS_SCREEN_ID, title: "Workbench", Component: createWorkbenchScreen(tasks, "tasks") }));
        for (const [id, view] of Object.entries(LEGACY_SCREENS)) track(client.addScreen({ id, title: "Workbench", Component: createWorkbenchScreen(tasks, view) }));
        track(client.addWorkspacePanel({ id: "tasks", title: "Tasks", icon: "ListTodo", context: "workspace", Component: createWorkspaceTasksPanel(tasks) }));
        track(client.addWorkspacePanel({ id: DETAILS_PANEL_ID, title: "Details", icon: "PanelRight", context: "workspace", Component: createDetailsPanel(client) }));
        track(client.addWorkspacePanel({ id: "checks", title: "Checks", icon: "GitPullRequest", context: "workspace", Component: createChecksPanel(tasks) }));
        track(
          client.addCommandCenterItem({
            id: "morphise-checks",
            title: "Open this workspace's pull request checks",
            icon: "GitPullRequest",
            keywords: ["checks", "ci", "pull request", "pr", "review", "fix"],
            context: "workspace",
            onSelect: ({ openPanel }) => openPanel("checks"),
          }),
        );
        track(client.addSidebarHeaderItem({ id: "workbench", title: "Workbench", Component: createWorkbenchSidebarItem(tasks) }));
        track(registerTaskNavigationActions(client, WORKBENCH_SCREEN_ID));
        track(client.addScreen({ id: DISPATCH_SCREEN_ID, title: "Dispatch", Component: createDispatchScreen(tasks) }));
        track(
          client.addCommandCenterItem({
            id: "morphise-dispatch",
            title: "Dispatch: start several agents in new workspaces",
            icon: DISPATCH_ICON,
            keywords: ["dispatch", "batch", "parallel", "agents", "prompts", "new workspace"],
            context: "global",
            onSelect: ({ openScreen }) => openScreen({ screenId: DISPATCH_SCREEN_ID }),
          }),
        );
        track(
          client.addCommandCenterItem({
            id: "morphise-tasks-workspace",
            title: "Open this workspace's tasks",
            icon: "ListTodo",
            keywords: ["tasks", "board", "kanban"],
            context: "workspace",
            onSelect: ({ openPanel }) => openPanel("tasks"),
          }),
        );
        track(
          client.addCommandCenterItem({
            id: "morphise-task-from-chat",
            title: "Add this chat to your tasks",
            icon: "ListPlus",
            keywords: ["task", "todo", "kanban", "follow up"],
            context: "agent",
            onSelect: ({ agent, workspace }) => runTaskCommand(tasks, agent.id, workspace.id, ""),
          }),
        );
      },
    },
    {
      name: "prompts",
      key: ({ prompts }) => json(prompts),
      register({ prompts }, track) {
        if (prompts.length) track(client.addComposerItem({ id: "morphise-prompts", Component: createPromptPicker(prompts) }));
      },
    },
    {
      name: "notes",
      key: ({ profile, stats }) => json([extraOn(profile.chat, "artifacts"), stats.enabled]),
      register({ profile, stats }, track) {
        const cards = {
          artifacts: extraOn(profile.chat, "artifacts"), stats: stats.enabled,
          team: { subscribe: subscribeSwarmStatus, read: getAgentSwarmStatus, open: openSwarmPanel },
        };
        track(client.addAgentPanel({ id: "notes", title: "Notes", icon: "NotebookPen", Component: NotesPanel }));
        track(client.addAgentPanel({ id: "activities", title: "Activities", icon: "Activity", Component: createActivitiesPanel(client, cards) }));
        // The right sidebar's "+" menu lists only workspace panels, so Activities there is a workspace panel that follows
        // the chat in focus.
        track(client.addWorkspacePanel({ id: "activities-sidebar", title: "Activities", icon: "Activity", locations: ["explorer", "workspace"], Component: createActivitiesSidebar(client, cards) }));
        track(
          client.addCommandCenterItem({
            id: "morphise-activities",
            title: "Open this chat's Activities",
            icon: "Activity",
            keywords: ["activities", "brief", "status", "steps", "swarm", "members", "needs you"],
            context: "agent",
            onSelect: ({ workspaceLayout }) => { workspaceLayout.open({ panelId: "activities-sidebar" }, { placement: { type: "explorer" } }); workspaceLayout.explorer.show(); },
          }),
        );
        track(registerTitleCommand(client));
        track(
          client.addCommandCenterItem({
            id: "morphise-notes",
            title: "Open this chat's notes",
            icon: "NotebookPen",
            keywords: ["notes", "todo", "scratch"],
            context: "agent",
            onSelect: ({ openPanel }) => openPanel("notes"),
          }),
        );
      },
    },
    {
      name: "reminders.headerButtons",
      key: ({ directory }) => json(directory.workspaces),
      register({ directory }, track) {
        for (const workspaceId of directory.workspaces) {
          const registration = client.addHeaderButton({ id: "morphise-remind", workspaceId, button: remindButton });
          track(() => registration.remove());
        }
      },
    },
    {
      name: "reminders.commands",
      key: () => "always",
      register(_input, track) {
        track(
          client.addSlashCommand({
            name: RESERVED_SLASH_COMMANDS.remind,
            description: "Remind me about this chat later",
            argumentHint: "45m, 17:30, tomorrow 9am or clear",
            context: "agent",
            onSubmit: ({ agent, workspace, args }) => runRemindCommand(tasks, agent.id, workspace.id, args),
          }),
        );
        track(
          client.addSlashCommand({
            name: RESERVED_SLASH_COMMANDS.bookmark,
            description: "Bookmark this chat's last answer",
            argumentHint: "an optional note",
            context: "agent",
            onSubmit: ({ agent, workspace, args }) => tasks.bookmarkLastAnswer(agent.id, workspace.id, args),
          }),
        );
        track(
          client.addCommandCenterItem({
            id: "morphise-bookmark",
            title: "Bookmark this chat's last answer",
            icon: "Bookmark",
            keywords: ["bookmark", "save", "answer", "keep"],
            context: "agent",
            onSelect: ({ agent, workspace }) => tasks.bookmarkLastAnswer(agent.id, workspace.id, ""),
          }),
        );
        track(
          client.addCommandCenterItem({
            id: "morphise-copy-turn",
            title: "Copy this chat's last turn as Markdown",
            icon: "ClipboardCopy",
            keywords: ["copy", "turn", "markdown", "share", "answer"],
            context: "agent",
            // The prompt, the replies and one line per tool call, from the chat's recent history.
            onSelect: async ({ agent, paseo }) => {
              const page = await paseo.agents.ref(agent.id).timeline.refetch({ direction: "tail", limit: 400 });
              const markdown = lastTurnMarkdown(page.entries);
              if (!markdown) throw new Error("This chat has no prompt in its recent history to copy");
              await copyText(markdown);
            },
          }),
        );
        track(
          client.addCommandCenterItem({
            id: "morphise-bookmarks",
            title: "Open bookmarks",
            icon: "Bookmark",
            keywords: ["bookmarks", "saved", "answers"],
            context: "global",
            onSelect: ({ openScreen }) => openScreen({ screenId: WORKBENCH_SCREEN_ID, params: { view: "bookmarks" } }),
          }),
        );
        track(
          client.addSlashCommand({
            name: RESERVED_SLASH_COMMANDS.task,
            description: "Add a task linked to this chat",
            argumentHint: "Fix login p1 @bug #review due:fri tomorrow 9am",
            context: "agent",
            onSubmit: ({ agent, workspace, args }) => runTaskCommand(tasks, agent.id, workspace.id, args),
          }),
        );
        for (const minutes of REMINDER_PRESETS) {
          track(
            client.addCommandCenterItem({
              id: `morphise-remind-${minutes}`,
              title: `Remind me about this chat in ${presetTitle(minutes)}`,
              icon: "AlarmClock",
              keywords: ["remind", "reminder", "later"],
              context: "agent",
              onSelect: ({ agent, workspace }) =>
                tasks.apply({ kind: "remindChat", agentId: agent.id, workspaceId: workspace.id, title: agent.title ?? "Chat", reminder: reminderAt(new Date(Date.now() + minutes * 60_000), new Date()) }).then(() => {}),
            }),
          );
        }
        track(
          client.addCommandCenterItem({
            id: "morphise-remind-clear",
            title: "Clear this chat's reminder",
            icon: "BellOff",
            keywords: ["remind", "reminder", "done"],
            context: "agent",
            onSelect: ({ agent, workspace }) => runRemindCommand(tasks, agent.id, workspace.id, "clear"),
          }),
        );
      },
    },
    {
      name: "header.buttons",
      key: ({ profile, directory }) => json([profile.header.buttons, directory.workspaces]),
      register({ profile, directory }, track) {
        for (const workspaceId of directory.workspaces) {
          for (const button of profile.header.buttons) {
            const registration = client.addHeaderButton({ id: button.id, workspaceId, button: toButton(button, { kind: "focused" }, deps) });
            track(() => registration.remove());
          }
        }
      },
    },
    {
      // Session stats: the Stats panel and its Command Center item. Its card is in Activities ("notes" above).
      name: "stats",
      key: ({ stats }) => json(stats),
      register({ stats }, track) {
        if (!stats.enabled) return;
        const read = statsReader(client);
        if (stats.desktopStrip && Platform.OS === "web") track(startStatsStrip(read));
        track(client.addAgentPanel({ id: STATS_PANEL_ID, title: "Stats", icon: "Gauge", Component: createStatsPanel(read) }));
        track(
          client.addCommandCenterItem({
            id: "morphise-stats",
            title: "Open this chat's session stats",
            icon: "Gauge",
            keywords: ["stats", "tokens", "cache", "speed", "usage", "steps", "time"],
            context: "agent",
            onSelect: ({ openPanel }) => openPanel(STATS_PANEL_ID),
          }),
        );
      },
    },
    {
      name: "composer.pills",
      key: ({ profile, directory }) => json([profile.composer.pills, directory.agents]),
      register({ profile, directory }, track) {
        for (const agent of directory.agents) {
          for (const pill of profile.composer.pills) {
            const registration = client.addComposerPill({
              id: pill.id,
              workspaceId: agent.workspaceId,
              agentId: agent.id,
              button: toButton(pill, { kind: "agent", agentId: agent.id }, deps),
            });
            track(() => registration.remove());
          }
        }
      },
    },
    {
      name: "composer.controls",
      key: ({ profile }) => json(profile.composer.controls),
      register({ profile }, track) {
        for (const control of profile.composer.controls) {
          track(client.addComposerItem({ id: control.id, Component: createComposerControl(control, deps) }));
        }
      },
    },
    {
      name: "slashCommands",
      key: ({ profile }) => json(profile.slashCommands),
      register({ profile }, track) {
        for (const command of profile.slashCommands) {
          track(
            client.addSlashCommand({
              name: command.name,
              description: command.description,
              argumentHint: command.argumentHint,
              context: "agent",
              onSubmit: ({ agent }) => runAction(command.action, { kind: "agent", agentId: agent.id }, deps),
            }),
          );
        }
      },
    },
    {
      name: "commandCenter",
      key: ({ profile }) => json(profile.commandCenter),
      register({ profile }, track) {
        for (const item of profile.commandCenter) {
          track(
            client.addCommandCenterItem({
              id: item.id,
              title: item.title,
              icon: item.icon,
              keywords: item.keywords,
              context: "global",
              onSelect: () => runAction(item.action, { kind: "focused" }, deps),
            }),
          );
        }
      },
    },
    {
      name: "newWorkspace.presets",
      key: ({ profile }) => json(profile.newWorkspace.presets),
      register({ profile }, track) {
        const presets = profile.newWorkspace.presets;
        if (presets.length) track(client.addNewWorkspaceItem({ id: "presets", Component: createPresetField(presets) }));
      },
    },
  ];
}
