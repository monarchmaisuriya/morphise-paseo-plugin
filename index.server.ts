import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerMcpManagerServer } from "./server/mcp-manager/register";
import { registerBranches } from "./server/branches";
import { registerMachineCleanerServer } from "./server/machine-cleaner/register";
import { registerAgentTreeNotifications } from "./server/agent-tree-notifications/register";
import { registerWorkspaceBrowserServer } from "./server/workspace-browser";
import { registerFileLinks } from "./server/file-links";
import { registerQuestionGuidance } from "./server/question-guidance";
import { registerClaudeArtifactsServer } from "./server/claude-artifacts";
import { registerSiteIcons } from "./server/site-icons";
import { registerAutoFixServer } from "./server/auto-fix.register";
import { readImageFile, readTextFile, revealPath } from "./server/files";
import { watchSettings } from "./server/settings-watch";
import { createPlanTools } from "./server/plan-tools";
import { createStepsPublication } from "./server/step-publication";
import { createTurnRecap } from "./server/turn-recap";
import { registerAgentActions } from "./server/agent-actions";
import { registerEditorTargets } from "./server/editor-targets";
import { registerDailyProviderChecks, registerProviderUpdates } from "./server/provider-updates";
import { createTitleJobs, type TitlePaseo } from "./server/titles";
import { agentsBoardSettings } from "./shared/agents-board";
import { applyTitle, startTitle, titleSettings, titleStatus, undoTitle } from "./shared/agent-titles";
import { createTaskKeeper } from "./server/task-keeper";
import { createShowHook, createShowTool, createShowWindows, readShowSetting } from "./server/show";
import { registerMedia } from "./server/polish/media.register";
import { registerPages } from "./server/polish/pages.register";
import { registerUpdate } from "./server/polish/update.register";
import { registerRun } from "./server/run/register";
import { profileSettings } from "./shared/document";
import { groupOrderSettings, projectGroupsSettings } from "./shared/project-groups";
import { registerProjectActions } from "./server/project-actions";
import { registerIndependentProjects } from "./server/independent-projects";
import { registerAddProject } from "./server/add-project";
import { registerIslands } from "./server/islands/register";
import { registerProjectIcons } from "./server/project-icons";
import { registerStats } from "./server/stats/register";
import { registerActivity } from "./server/activity/register";
import { registerQuickChat } from "./server/quick-chat/register";
import { registerWork } from "./server/work.register";
import { registerConnections } from "./server/connections/register";
import { remindersKeeper } from "./shared/reminder-contracts";
import { showChannel, showResult, showSettings, showUsed } from "./shared/show";
import { bookmarkSettings } from "./shared/bookmarks";
import { readImage, readText, revealFile } from "./shared/files";
import { taskSettings } from "./shared/tasks";
import { bookmarksWatch, profileWatch, tasksWatch } from "./shared/watch";
import { MORPHISE_AGENT_TOOLS, toolPolicyRead } from "./shared/tool-policy";
import { createToolPolicyNote } from "./server/open-capabilities";
import { registerListeningPorts } from "./server/listening-ports";
import { registerKeepAwake } from "./server/keep-awake";
import { registerWorkspacePr } from "./server/workspace-pr.register";
import { optionalTeam } from "./shared/team/register";
import registerSwarmTeam from "./server/team/index.server";
import { registerActivities } from "./server/activities.register";
import { registerChatFinder } from "./server/chat-finder";
import { registerWorkspaceQuestions } from "./server/workspace-questions";
import { registerFileTab } from "./server/file-tab";
import { registerFileIcons } from "./server/file-icons";
import { extraEnabled, gatedServer, phoneNotifyOptions } from "./server/extras-gate";
import registerProjectArtifacts from "./server/project-artifacts/register";
import registerA2ui from "./server/a2ui/register";
import registerFolder from "./server/folder/register";
import { registerPhoneNotify } from "./server/phone-notify";
import { projectNotesSettings } from "./shared/notes";

export default function contribute(server: PluginServerContext) {
  const stopMcpManager = registerMcpManagerServer(server);
  registerEditorTargets(server);
  const stopProviderChecks = registerDailyProviderChecks(server, registerProviderUpdates(server));
  registerBranches(server);
  const stopMachineCleaner = registerMachineCleanerServer(server);
  const stopAgentTreeNotifications = registerAgentTreeNotifications(server);
  const stopBrowserCheck = registerWorkspaceBrowserServer(server);
  const stopFileLinks = registerFileLinks(server);
  const stopQuestionGuidance = registerQuestionGuidance(server);
  const stopClaudeArtifacts = registerClaudeArtifactsServer(server);
  registerSiteIcons(server);
  const stopAutoFix = registerAutoFixServer(server);
  registerConnections(server);
  const stopQuickChat = registerQuickChat(server);
  const stopWork = registerWork(server);
  // Each workspace's newest pull request from its chats, for the row and the status bar.
  const stopWorkspacePr = registerWorkspacePr(server);
  // Activities: each chat's brief beside the chat, and swarms a lead chat proposes and the person starts there.
  const stopActivities = registerActivities(server);
  registerChatFinder(server);
  registerWorkspaceQuestions(server);
  const stopSwarmTeam = optionalTeam(() => registerSwarmTeam(server, stopActivities.swarms));
  // The File item: the workspace's files, and a new empty file inside its folder.
  registerFileTab(server);
  registerFileIcons(server);
  const profile = server.registerSettings(profileSettings);
  server.handle(profileWatch, watchSettings(profile));
  // Ported features: each one's hooks run only while its switch in Settings is on.
  const stopArtifacts = registerProjectArtifacts(gatedServer(server, extraEnabled(profile, "artifacts")));
  const stopA2ui = registerA2ui(gatedServer(server, extraEnabled(profile, "a2ui")));
  // Folder adds no hooks, only RPCs its panels call; its switch hides the panels (client/sections.tsx).
  const stopFolder = registerFolder(server);
  const stopPhoneNotify = registerPhoneNotify(server, gatedServer(server, extraEnabled(profile, "phoneNotify")), phoneNotifyOptions(profile));
  const tasks = server.registerSettings(taskSettings);
  server.handle(tasksWatch, watchSettings(tasks));
  const bookmarks = server.registerSettings(bookmarkSettings);
  server.handle(bookmarksWatch, watchSettings(bookmarks));
  // The Agents view: its settings, and Stop and Rename through Paseo's CLI (the SDK has neither).
  server.registerSettings(agentsBoardSettings);
  // "Your groups" in the sidebar view: the user's project groups, shared by every app on this daemon.
  server.registerSettings(projectGroupsSettings);
  server.registerSettings(groupOrderSettings);
  // Notes for each project (the Notes pill, client/notes-pill.tsx); chats and workspaces keep theirs in their own metadata.
  server.registerSettings(projectNotesSettings);
  // Remove project in "Your groups", through Paseo's CLI (the SDK has no call for it).
  registerProjectActions(server);
  const stopIndependentProjects = registerIndependentProjects(server);
  registerAddProject(server);
  registerIslands(server);
  registerProjectIcons(server);
  // Session stats and conversation search, read from the Claude Code and Codex log files (never from Paseo's
  // timeline, which would resume a finished agent). Registers its own "stats" settings.
  const stopStats = registerStats(server);
  registerActivity(server);
  // The status bar's Ports item: listening TCP ports on this computer, and Stop for their process.
  registerListeningPorts(server);
  // The status bar's Keep awake item (Mac): Caffeine, or Cocaine with the lid closed.
  const stopKeepAwake = registerKeepAwake(server);
  const agentActions = registerAgentActions(server);
  // "Generate a title" on an agent card: a hidden helper agent writes it, the CLI applies it.
  const titlesSettings = server.registerSettings(titleSettings);
  const titles = createTitleJobs({
    readSettings: async () => {
      const state = await titlesSettings.read();
      return state.status === "ready" ? state.values : titleSettings.schema.parse({});
    },
    rename: async (agentId, title) => {
      const result = await agentActions.rename({ agentId, title });
      return result.ok ? null : result.error;
    },
  });
  // The job goes on after this call returns, so it gets the plugin's own API.
  server.handle(startTitle, ({ agentId, preview, stream }) => titles.start(agentId, server.paseo as unknown as TitlePaseo, preview, stream));
  server.handle(titleStatus, ({ jobId }) => titles.status(jobId));
  server.handle(applyTitle, ({ jobId }, { paseo }) => titles.apply(jobId, paseo as unknown as TitlePaseo));
  server.handle(undoTitle, ({ jobId }, { paseo }) => titles.undo(jobId, paseo as unknown as TitlePaseo));
  server.handle(readImage, readImageFile);
  server.handle(readText, readTextFile);
  server.handle(revealFile, revealPath);
  // Opt-in (Settings, Chat, Turn recap): one summary row after each top-level turn.
  const recap = createTurnRecap(profile);
  const stopRecap = server.addHook("agent.turn.after", async (payload, context) => {
    await recap(payload, context);
    return undefined;
  });
  // While the steps card is on, Claude agents launch with Claude Code's task-list tools, so they
  // publish the plan the card draws (newer models do not get those tools by default).
  const stopPlanTools = server.addHook("agent.open.before", createPlanTools(profile));
  const stepsPublication = createStepsPublication(profile);
  const stopStepsPublication = stepsPublication.register(server);
  const stopPlanInstruction = server.addHook("agent.open.before", stepsPublication.open);
  // The daemon side of Morphise's chat rows, pages and media (ported code, credits in NOTICE.md).
  const stopPolish = [registerMedia, (polish: PluginServerContext, reader: typeof profile) => registerPages(polish, reader, bookmarks), registerUpdate].map((register) => register(server, profile));
  // Shell commands the user runs from a chat (/run, Run buttons), ported from Shell Yeah (see NOTICE.md).
  const stopRun = registerRun(server, profile);
  const keeper = createTaskKeeper(tasks);
  // A row can still be being written when the app leaves, so it is written with the plugin's own API.
  server.handle(remindersKeeper, (input, { signal }) => keeper.watch(input, { signal, paseo: server.paseo }));
  // "Show in Paseo": agents can bring a chat, terminal, workspace or Morphise screen to the front of
  // the window M used last (on unless turned off; an unreadable setting counts as off).
  const showSetting = server.registerSettings(showSettings);
  const showOn = readShowSetting(() => showSetting.read(), console.log);
  const windows = createShowWindows();
  server.handle(showChannel, ({ windowId }, { push }) => windows.serve(windowId, push));
  server.handle(showUsed, ({ windowId, inFront }) => (windows.used(windowId, inFront), { ok: true as const }));
  server.handle(showResult, ({ requestId, ok, message }) => (windows.answer(requestId, ok, message), { ok: true as const }));
  const stopShowTool = server.addHook("agent.open.before", createShowHook({ enabled: showOn, tool: createShowTool({ windows, enabled: showOn, log: console.log }) }));
  // Which of Morphise's agent tools each provider's Paseo tool policy blocks, for a line in Settings.
  const toolPolicy = createToolPolicyNote(MORPHISE_AGENT_TOOLS);
  const stopToolPolicy = server.addHook("agent.open.before", toolPolicy.hook);
  server.handle(toolPolicyRead, () => toolPolicy.read());
  return () => {
    stopMcpManager();
    stopMachineCleaner();
    stopProviderChecks(); stopAgentTreeNotifications(); stopBrowserCheck(); stopFileLinks(); stopQuestionGuidance(); stopClaudeArtifacts();
    stopQuickChat();
    stopIndependentProjects();
    stopWork();
    stopWorkspacePr();
    stopSwarmTeam();
    stopActivities();
    stopStats();
    stopShowTool();
    stopToolPolicy();
    stopArtifacts();
    stopA2ui();
    stopFolder();
    stopPhoneNotify();
    stopKeepAwake();
    windows.stop();
    stopRecap();
    stopPlanTools();
    stopPlanInstruction();
    stopStepsPublication();
    stopPolish.forEach((stop) => stop());
    keeper.dispose();
    // Marks running commands interrupted and ends their processes before the plugin stops.
    return Promise.all([stopRun(), stopAutoFix()]).then(() => undefined);
  };
}
