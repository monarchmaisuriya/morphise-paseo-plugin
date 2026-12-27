import {
  type AgentRef,
  type Group,
  type PluginHostSummary,
  type PluginSidebarViewProps,
  type ProjectRef,
  type TerminalRef,
  type WorkspaceRef,
  useAgent,
  useAgents,
  useHosts,
  usePaseo,
  useProject,
  useProjects,
  useSettings,
  useTerminals,
  useComposers,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { copyText, ProjectIcon, ProviderIcon, useToast } from "@getpaseo/plugin/client/ui";
import { archiveOutcome } from "./archive-result";
import { type ComponentProps, type ReactNode, type RefObject, Fragment, createContext, useContext, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ProjectFolderIcon } from "./project-folder-icon";
import { IndependentMembersPage, useIndependentProject } from "./independent-members-menu";
import { ChangeFolderPage, OpenInEditorPage, type ProjectMenuDeps, RenameProjectPage } from "./project-menu";
import { projectFallback, projectIconSource } from "../shared/project-icons";
import { isMainCheckout, MAIN_CHECKOUT_LABEL } from "../shared/checkout-kind";
import { Animated, Platform, Pressable, ScrollView, Text as NativeText, View } from "react-native";
import {
  capRows,
  ROW_LIMIT,
  compareWorkspaces,
  type Filter,
  groupKeys,
  headingKind,
  isProtected,
  isVisible,
  matchesFilter,
  type NestedGroup,
  nestInGroups,
  emptyProjectsToList,
  byLastUsed,
  orderGroupsByLastUsed,
  orderProjectsByLastUsed,
  underOwnProject,
  orderGroups,
  projectKeyOf,
  projectTitleOf,
  STATUS_TITLES as PROVIDER_STATUS_TITLES,
  workspaceName,
} from "../shared/arrange";
// Sidebar input waits include unanswered chat questions as well as permission requests.
const STATUS_TITLES = { ...PROVIDER_STATUS_TITLES, needs_input: "Waiting on you" };
import { carryProject, createGroup, type Decoration, deleteGroup, dropGroup, dropProject, dropProjectWhileAutoOrdered, EMPTY_PROJECT_GROUPS, groupOrderSettings, moveGroup, moveProject, newGroupId, type ProjectGroups, projectGroupsSettings, renameGroup, setDecoration } from "../shared/project-groups";
import { DecorIcon, DecorPicker } from "./decor-picker";
import type { RemoveProjectResult } from "../shared/project-actions";
import { type DragApi, DragGhost, useBoardDrag, useCardDragHandlers } from "./board/drag";
import { attentionOrder, needsAttention, nextAttention } from "../shared/attention";
import { askingIndicator, chatGroupKey, chatIndicator, chatMatches, chatName, compareChats, isSidebarChat } from "../shared/chat-status";
import { branchSegments, parentStem } from "../shared/tree-lines";
import { INDICATORS, type Indicator, type Profile } from "../shared/profile";
import { stepsOptions } from "../shared/steps";
import { type AttentionList, waitingChildren, resolvedChatIndicator } from "./attention";
import { useChatLine, type ChatLines } from "./chat-lines";
import { type ChatListing, chatTree, DEFAULT_CHAT_ROWS, DEFAULT_REMINDER_ROWS, SUB_AGENT_ROWS, effectiveIndicator, listedChatKeys, listedSubAgents, listedTopChats, listsChats, matchingTree, MARK_KEY, markApplies, owningRowKey, type RowShows, rowShows, rowTitle, sectionTree, statusShownOnActiveRow } from "../shared/row-meta";
import { newTaskId } from "./board/card-editor";
import { isDue, type Reminder } from "../shared/reminders";
import { formatDue, formatElapsed } from "../shared/time-text";
import { RECENT_ACTIVITY_HOURS, sidebarLook, type ViewState, viewStateSettings } from "../shared/view-state";
import { recentActivity, recentRows } from "../shared/recent-activity";
import { createValueStore, type ValueStore, useValue } from "./profile-store";
import { refOn, registerShowNavigator } from "./show";
import { useReminderClock } from "./reminder-clock";
import { type AlertEntry, remindersOf } from "./reminder-alerts";
import { type PickerDeps, ReminderPicker, type ReminderTarget } from "./reminder-picker";
import { StatusBarHost } from "./status-bar";
import { PANE_BOTTOM_INSET } from "./polish/web/sidebar-rail";
// The sidebar footer strip below Morphise's view when every footer item sits in the rail (its bottom padding).
const SIDEBAR_FOOT_STRIP = 8;
import { followUpTask, snoozeTime, workspaceTask } from "../shared/task-ops";
import { type ApplyTaskOperations, type TaskStore, tasksOf } from "./task-store";
import { Button, Dropdown, Field, Icon as KitIcon, IconButton, MenuItem, PopoverHost, Tag, type Tokens, useTokens } from "./ui/kit";
import { isDarkSurface, PURPLE, REMINDER_DUE, statusColor, tileColor, withAlpha } from "./ui/hues";
import { usePulse } from "./ui/pulse";
import { SidebarStatusMark } from "./sidebar-status-mark";
import { StatusSpinner } from "./status-spinner";
import { statusDot } from "../shared/status-dot";
import { statusTooltip } from "../shared/status-tooltip";
import { SourceTile, TILE_BADGE_SIZE, TILE_SIZE, useChatSource } from "./source-tile";
import { PROVIDER_STACK_CHATS, ProviderStack } from "./provider-stack";
import { providerIconColor } from "./provider-icons";
// A chat row's tile, sized to its smaller text.
import { isBotChat } from "../shared/chat-source";
import { StepsCards } from "./steps-card";
import { DISPATCH_ICON, DISPATCH_SCREEN_ID, screenOpener } from "./dispatch";
import type { PullRequestInfo, ServiceInfo, WorkspaceInfo } from "./workspaces";
import { archiveConfirm, atRiskOfArchive, type HostWorkspace, markableDone, useHostAttention, useHostWorkspaces } from "./host-workspaces";
import { viewPresence } from "./view-presence";
import { createHoverTracker, type HoverTracker, useHovered } from "./hover-tracker";
import { afterPointerMoves, cannotHover, isMac, useFocusWithin, useTooltip } from "./web";
import { radius, scaledFont } from "../shared/design/tokens";
import { FOCUS_TAB_SETUP, FOCUS_TABS, focusSelections, focusStatuses, toggleFocus, sidebarSummary, semanticLine, rowLine, sidebarTime, sidebarTimestamp, type FocusTab } from "../shared/sidebar-focus";
import { FocusOption, SidebarFocusDropdown } from "./sidebar-focus";
import { usePrefs } from "./polish/prefs";
import { useSidebarMessage } from "./use-sidebar-message";
import { RuntimeDetails, RuntimeStrip, runtimeWindow, useSidebarRuntime, type SidebarRuntime } from "./sidebar-runtime";
import { WorkspaceUsage } from "./workspace-usage";
import { DetailFact } from "./detail-fact";
import { FOLDED_CARD_GAP, QuickChatSidebarSection } from "./quick-chat-sidebar";
import { quickChatSidebarSettings } from "../shared/quick-chat-sidebar";
import { installSidebarAccordionLayout, SidebarAccordion } from "./sidebar-accordion";
import { useNavigationHistory } from "./nav-buttons";
import { bottomSectionSettings, SIDEBAR_DESIGN, SIDEBAR_PANEL_ORDER, sidebarBottomSpace, sidebarEndClearance, sidebarPanelOrder, WIDE_ONLY_BOTTOM_SECTIONS, STATUS_SECTIONS, STATUS_SECTION_TITLES, statusSectionSettings, type StatusSection } from "../shared/sidebar-sections";
import { useDeviceValue } from "./device-choices";
import { type NestedAgent, nestedSections, STATUS_SECTION_STATES, statusLayoutGroups, statusLayoutKey, statusSectionDetail } from "../shared/sidebar-status-layout";
import { SidebarSectionHeader } from "./sidebar-section-header";
import { externalSidebarSections } from "./sidebar-section-registry";
import { noteShownWorkspace, openLink, setOwnLinkHost } from "./open-link";

// How a muted row draws its parts: how far they fade, and whether they also go grey (this device's "Monochrome muted rows").
type Muting = { opacity: number; monochrome: boolean };
const MutedContent = createContext<Muting | null>(null);
// `keepColour`: a status (spinner, or the source tile carrying one) only fades; a status colour is never taken away.
function mutedStyle(muting: Muting | null, keepColour = false) {
  return muting === null ? undefined : { opacity: muting.opacity, ...(Platform.OS === "web" && muting.monochrome && !keepColour ? { filter: "grayscale(1)" } : {}) };
}
function Text(props: ComponentProps<typeof NativeText>) {
  const muting = useContext(MutedContent);
  const unread = props.accessibilityLabel === "New unread result" || props.children === "New";
  return <NativeText {...props} style={[props.style, unread ? undefined : mutedStyle(muting)]}><MutedContent.Provider value={null}>{props.children}</MutedContent.Provider></NativeText>;
}
// A row's marks (status spinner, source tile, provider icons) are drawn by their own components, outside the muted Text and
// Icon wrappers; on a muted row they fade with the rest of it, and all but status marks also go monochrome.
function MutedMark({ children, status = false, alreadyFaded = false }: { children: ReactNode; status?: boolean; alreadyFaded?: boolean }) {
  const muting = useContext(MutedContent);
  return muting === null ? <>{children}</> : <View style={mutedStyle(alreadyFaded ? { ...muting, opacity: 1 } : muting, status)}>{children}</View>;
}
// What still asks for the user's attention on a muted row (a reminder) keeps its full colour.
function Unmuted({ children }: { children: ReactNode }) {
  return <MutedContent.Provider value={null}>{children}</MutedContent.Provider>;
}
function Icon(props: ComponentProps<typeof KitIcon>) {
  const muting = useContext(MutedContent);
  return <View style={mutedStyle(muting)}><KitIcon {...props} /></View>;
}
// Paseo's provider artwork, muted with the row like every other icon: a muted row's provider mark is grey and faded too.
// A small, thin pencil after a row's name while a message box holds text not sent yet: the chat's own, or for a workspace row any
// of its chats'. Muted, and never faded with a muted row: an unsent message is something to come back to. Paseo keeps each chat's
// composer whether or not its tab is open.
const DRAFT_ICON = { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/></svg>' };
function hasDraft(composers: readonly { prompt: string }[]) {
  return composers.some((composer) => composer.prompt.trim().length > 0);
}
function DraftIcon({ testID, color }: { testID: string; color: string }) {
  return <Unmuted><View accessibilityRole="image" accessibilityLabel="Unsent draft" testID={testID} style={{ flexShrink: 0, opacity: 0.8 }}><KitIcon icon={DRAFT_ICON} size={10} color={color} /></View></Unmuted>;
}
function DraftMark({ agent, color }: { agent: AgentRef; color: string }) {
  return hasDraft(useComposers({ agentId: agent.id })) ? <DraftIcon testID={`draft-mark-${agent.key}`} color={color} /> : null;
}
// One hook per chat, so a workspace row learns of a draft in any of its chats; each probe reports up and draws nothing.
function DraftProbe({ agent, report }: { agent: AgentRef; report(key: string, draft: boolean): void }) {
  const draft = hasDraft(useComposers({ agentId: agent.id }));
  useEffect(() => { report(agent.key, draft); return () => report(agent.key, false); }, [agent.key, draft]);
  return null;
}
function WorkspaceDraftMark({ agents, workspaceKey, color }: { agents: readonly AgentRef[]; workspaceKey: string; color: string }) {
  const [drafts, setDrafts] = useState<ReadonlySet<string>>(new Set());
  const report = useCallback((key: string, draft: boolean) => setDrafts((current) => {
    if (current.has(key) === draft) return current;
    const next = new Set(current);
    if (draft) next.add(key); else next.delete(key);
    return next;
  }), []);
  return <>{agents.map((agent) => <DraftProbe key={agent.key} agent={agent} report={report} />)}{drafts.size ? <DraftIcon testID={`draft-mark-${workspaceKey}`} color={color} /> : null}</>;
}

type ViewConfig = Profile["sidebar"]["view"];
type Theme = PluginSidebarViewProps["theme"];



const DEFAULT_VIEW_STATE: ViewState = viewStateSettings.schema.parse({});
// Hides the list's scrollbar in browsers (react-native-web passes these through); native uses showsVerticalScrollIndicator.
const HIDDEN_SCROLLBAR = (Platform.OS === "web" ? { scrollbarWidth: "none" } : {}) as object;
// Sticky Status headers stack at the top of the list (Awaiting, then Ongoing, then Completed, in the chosen order) and stay
// there while the rows scroll under them, folded or not. Sticky positioning is web-only (React Native has none for nested
// views). The section's wrappers become layout-transparent so every header sticks against the whole column of sections, not
// only its own section. The strip behind each card is the sidebar colour, so rows passing under its gap and corners stay hidden.
const STICKY = Platform.OS === "web";
const SECTION_END_GAP = 16;
const FLAT_GAP = 8;
const LAYOUT_TRANSPARENT = { display: "contents" } as object;
// The first header carries the 8px top gap itself, so it still lines up with the first app rail icon while pinned.
const STICKY_TOP_GAP = 8;
// The gap above the first card: on web it follows the app rail's head, which the rail measures so the first card's top meets
// the top of the workspace's tab cards; elsewhere, and without the rail, the usual 8px.
const FIRST_CARD_GAP = (Platform.OS === "web" ? `var(--morphise-rail-head, ${STICKY_TOP_GAP}px)` : STICKY_TOP_GAP) as unknown as number;
// Where a stacked header sticks: under the first card's own gap (the rail head) and the cards above it, 4px apart.
const stickyTop = (index: number, height: number) => (Platform.OS === "web" ? `calc(var(--morphise-rail-head, ${STICKY_TOP_GAP}px) + ${index * (height + 4)}px)` : STICKY_TOP_GAP + index * (height + 4)) as unknown as number;
const stickyHeader = (index: number, height: number, page: string) => ({ position: "sticky", top: index === 0 ? 0 : stickyTop(index, height), paddingTop: index === 0 ? FIRST_CARD_GAP : 0, zIndex: 2, backgroundColor: `var(--colors-surface-sidebar, ${page})` }) as object;
// Touch screens get finger-sized rows and always-visible row buttons. Paseo reports its sidebar as
// "compact" on desktop too, so the input decides this (no hover), not the layout.
const TOUCH = cannotHover();
const REMINDERS_GROUP = "reminders";

// The open menu and expanded groups live outside the view, so they survive the view
// being rebuilt when its options change.
// Selection mode (bulk actions) lives here too: workspace keys, so it survives a rebuild and each
// action goes to the workspace's own host.
const viewUi = createValueStore<{ menu: "filter" | "view" | null; expanded: readonly string[]; selecting: boolean; selected: readonly string[] }>({
  menu: null,
  expanded: [],
  selecting: false,
  selected: [],
});

// When the open workspace became the open one, kept outside the view: every Display change
// rebuilds the view, and a fresh ref would make a just-set Unread mark look older than the visit.
const openedAt: { key: string | null; at: number } = { key: null, at: 0 };

const toggleSelected = (workspaceKey: string) => {
  const ui = viewUi.get();
  viewUi.set({ ...ui, selected: ui.selected.includes(workspaceKey) ? ui.selected.filter((key) => key !== workspaceKey) : [...ui.selected, workspaceKey] });
};

const CHAT_CARD_INSET = 4;
const COLUMN = { gap: 8, chat: TILE_SIZE } as const;
function viewStyles(theme: Theme, config: ViewConfig, look: ReturnType<typeof sidebarLook>) {
  const c = theme.colors;
  const { height, childHeight, textSize, groupGap, rowPad, branchLines, branchRadius } = look;
  // Text follows Paseo's text size setting; the row text keeps this device's own size, scaled the same way.
  const size = (key: "sm" | "base") => scaledFont(theme, key);
  const rowText = scaledFont(theme, "base", textSize);
  return {
    scroll: { flex: 1 },
    header: { flexDirection: "row" as const, alignItems: "center" as const, minHeight: 36, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 8, gap: 8 },
    tools: { paddingHorizontal: 8, paddingBottom: 6, gap: 6 },
    // More space above a heading than below it: the heading belongs to the rows that follow.
    heading: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, minHeight: TOUCH ? 40 : 28, paddingLeft: 16, paddingRight: 12, marginTop: groupGap },
    headingText: { color: c.foregroundMuted, fontSize: size("sm"), flexShrink: 1, fontWeight: look.boldGroups ? ("600" as const) : ("400" as const) },
    count: { color: c.foregroundMuted, fontSize: size("sm"), opacity: 0.6 },
    // One grid for every row (COLUMN): icons centred in a 24px column at the row's start, names 8px after it.
    project: { flexDirection: "row" as const, alignItems: "center" as const, minHeight: TOUCH ? 44 : childHeight, marginHorizontal: 8, marginTop: 6, paddingLeft: rowPad, paddingRight: 4, borderRadius: radius.lg, gap: 2 },
    projectMain: { flex: 1, minWidth: 0, flexDirection: "row" as const, alignItems: "center" as const, gap: COLUMN.gap, minHeight: TOUCH ? 44 : childHeight },
    iconColumn: { width: TILE_SIZE, minHeight: STATUS_LINE, alignItems: "center" as const, justifyContent: "center" as const, flexShrink: 0 },
    tile: { width: 16, height: 16, borderRadius: radius.base, alignItems: "center" as const, justifyContent: "center" as const },
    // This device's "Folder icons": off skips folder images and shows the project's initial (its fold chevron still shows on hover).
    projectIcons: look.projectIcons,
    githubAvatars: look.githubAvatars,
    muteInactive: look.muteInactive,
    muting: { opacity: look.mutedRowOpacity, monochrome: look.mutedMonochrome },
    tileText: { fontSize: size("sm"), fontWeight: "600" as const },
    projectText: { color: c.foregroundMuted, fontSize: size("base"), flexShrink: 1 },
    row: { minHeight: height, marginHorizontal: 8, paddingLeft: rowPad, paddingRight: 6, borderRadius: radius.lg, flexDirection: "row" as const, alignItems: "center" as const, gap: 2 },
    rowMain: { flex: 1, minWidth: 0, minHeight: height, flexDirection: "row" as const, alignItems: "center" as const, gap: COLUMN.gap },
    // Two-line rows: the status mark and time line up with the title line.
    twoLine: { alignItems: "flex-start" as const, paddingVertical: 6 },
    // ...and so do the row's buttons: centred on that 20pt line (6pt down), not on the whole row.
    actions: { flexDirection: "row" as const, alignItems: "center" as const },
    actionsTwoLine: { alignSelf: "flex-start" as const, paddingTop: 6 + 10 - (TOUCH ? 32 : 24) / 2 },
    lines: { flex: 1, minWidth: 0, gap: 3 },
    line: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, minHeight: 20 },
    subLine: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8, minHeight: 16, overflow: "hidden" as const },
    meta: { color: c.foregroundMuted, fontSize: size("sm"), flexShrink: 1 },
    // Sub-agents hang off a thin line under their chat's tile. Chats need none: they share their workspace's card.
    branchDown: { position: "absolute" as const, top: 0, bottom: 0, width: 1, backgroundColor: c.border },
    branchTurn: { position: "absolute" as const, top: 0, borderLeftWidth: 1, borderBottomWidth: 1, borderBottomLeftRadius: branchRadius, borderColor: c.border },
    branchTee: { position: "absolute" as const, height: 1, backgroundColor: c.border },
    // Where a sub-agent's line sits: x of the line, x where the row's status slot starts, and the row's middle
    branch: {
      sub: { x: 8 + rowPad + TILE_SIZE / 2, to: 8 + rowPad + COLUMN.chat, middle: height / 2 },
      more: TOUCH ? 20 : 14,
      // The "Branch lines" display setting: off, no piece of line is drawn and rows keep their indent.
      shown: branchLines,
    },
    slot: { width: 16, alignItems: "center" as const, justifyContent: "center" as const },
    // An open workspace and the chats listed under it share one card, a little lighter than the list and as wide as a row.
    chatCard: { position: "absolute" as const, left: 8, right: 8, top: 0, bottom: 0, borderRadius: radius.lg, backgroundColor: withAlpha(c.surface2, 0.35) ?? c.surface1 },
    grandchild: { paddingLeft: rowPad + COLUMN.chat },
    // The open row: the theme's second surface, softened so it does not weigh more than the rows around it.
    selected: { backgroundColor: withAlpha(c.surface2, 0.7) ?? c.surface2 },
    hovered: { backgroundColor: c.surface1 },
    label: { color: c.foreground, fontSize: rowText, flexShrink: 1 },
    childLabel: { color: c.foregroundMuted, fontSize: scaledFont(theme, "base", 13), flexShrink: 1 },
    newBadge: { color: c.accent, fontSize: scaledFont(theme, "sm", 10), flexShrink: 0 },
    secondary: { color: c.foregroundMuted, fontSize: size("sm"), flexShrink: 1, opacity: 0.75 },
    time: { color: c.foregroundMuted, fontSize: size("sm"), marginLeft: "auto" as const, flexShrink: 0 },
    // Short times share a right edge and a width, so what stands before them lines up too.
    timeColumn: { marginLeft: 0, minWidth: 24, textAlign: "right" as const },
    added: { color: c.statusSuccess, fontSize: size("sm") },
    removed: { color: c.statusDanger, fontSize: size("sm") },
    dot: { width: 7, height: 7, borderRadius: 4 },
    more: { flexDirection: "row" as const, alignItems: "center" as const, gap: COLUMN.gap, minHeight: TOUCH ? 40 : 32, marginHorizontal: 8, paddingLeft: rowPad, borderRadius: radius.lg },
    moreText: { color: c.foregroundMuted, fontSize: rowText },
    bulk: { flexDirection: "row" as const, alignItems: "center" as const, gap: 2, minHeight: 40, paddingLeft: 16, paddingRight: 8, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface1 },
    empty: { color: c.foregroundMuted, fontSize: rowText, paddingHorizontal: 16, paddingVertical: 12 },
  };
}

type Styles = ReturnType<typeof viewStyles>;

interface Shared {
  props: PluginSidebarViewProps;
  styles: Styles;
  t: Tokens;
  // An active workspace's text colour while inactive workspace muting is enabled; icons keep their semantic colours.
  workspaceText?: string;
  config: ViewConfig;
  now: Date;
  runtime: SidebarRuntime;
  projectSummaries?: ReadonlyMap<string, ReturnType<typeof sidebarSummary>>;
  // The soonest reminder on any chat of each workspace.
  workspaceReminders: ReadonlyMap<string, TitledReminder>;
  // The states that chats and sub-agents listed under a workspace must have: a Status section's own, or the focus tab's; empty lists all.
  statuses: readonly Indicator[];
  // Inside a Status section: which section it is, and the section each chat and sub-agent belongs in by its own state.
  section?: { id: StatusSection; of: ReadonlyMap<string, StatusSection> };
  // Each chat's own reminder (on its follow-up task), for the alarm button on chat rows.
  chatReminders: ReadonlyMap<string, TitledReminder>;
  picker: PickerDeps;
  // Clears a task's reminder, or asks again in some minutes.
  done(taskId: string): void;
  later(taskId: string, minutes: number): void;
  // Opens Workbench, Tasks with the task's editor.
  openTask(taskId: string): void;
  // The Display "Show" choices.
  shows: RowShows;
  // Pull requests, checks, services and marks, which Paseo's workspace hooks do not carry, by the
  // workspace's host and id.
  infoOf(reference: { hostId: string; id: string }): HostWorkspace;
  // The host whose task document this app edits (null until known); see `linksTasks`.
  taskHost: string | null;
  // What each chat of that host asks of the person or has ready for them.
  chatLines: ValueStore<ChatLines>;
  // A host's chats waiting on the user, with their pending permission requests, which Paseo's
  // snapshots do not carry.
  attentionOf: Waiting;
  hosts: readonly PluginHostSummary[];
  // Every label in use, for the row menu's Labels list.
  labels: readonly string[];
  // "Show more" state for groups and for a workspace's chats.
  isExpanded(key: string): boolean;
  setExpanded(key: string, on: boolean): void;
  // Which chats and sub-agents are drawn under a workspace.
  listing: ChatListing;
  // The one row or heading the pointer is over (see hover-tracker.ts).
  hover: HoverTracker;
  // "Your groups": the saved groups, a change to them, and every project by key (for projects with no workspace).
  // `byLastUsed`: groups are ordered by when they were last used (Settings, Sidebar), so they cannot be moved by hand.
  groups: { doc: ProjectGroups; change(operation: (doc: ProjectGroups) => ProjectGroups): void; apply(operation: (doc: ProjectGroups) => ProjectGroups): Promise<void>; projectRefs: ReadonlyMap<string, ProjectRef>; byLastUsed: boolean };
  // "Your groups" in the workspace list: dragging projects between groups, and groups up and down (null while groups
  // are ordered by last use); null otherwise.
  drag: { projects: DragApi; groups: DragApi | null } | null;
  removeProject(projectId: string, force?: boolean): Promise<RemoveProjectResult>;
  projectMenu: ProjectMenuDeps;
  // Ids of the task host's projects whose folder is gone.
  missingFolders: ReadonlySet<string>;
}

// The drag column for Ungrouped, which has no group id.
const UNGROUPED_DROP = "~ungrouped";

// Where a dragged project or group will land: a thin accent line.
function DropLine({ shared }: { shared: Shared }) {
  return <View pointerEvents="none" style={{ height: 2, marginHorizontal: 12, marginVertical: 1, borderRadius: 1, backgroundColor: shared.t.c.accent }} />;
}

// The copy that follows the pointer while a project or group is dragged.
function DragPill({ title, shared }: { title: string; shared: Shared }) {
  const { t } = shared;
  return (
    <View style={{ marginHorizontal: 8, paddingHorizontal: 10, minHeight: 32, justifyContent: "center", borderRadius: radius.lg, backgroundColor: t.c.surface2, borderWidth: 1, borderColor: t.c.border }}>
      <Text style={{ color: t.c.foreground, fontSize: t.size("base") }} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

// The group whose name is being edited in its heading (a new group starts so); null for none.
const renamingGroup = createValueStore<string | null>(null);

function report(toast: ReturnType<typeof useToast>, what: string) {
  return (error: unknown) => toast.error(`Could not ${what}: ${error instanceof Error ? error.message : String(error)}`);
}

// The alarm button on a chat row and the reminder picker it opens under the row. Long-pressing the
// row opens it too: Paseo's own chat menu cannot take plugin items.
function useRemindToggle() {
  const [open, setOpen] = useState(false);
  return { open, toggle: () => setOpen((value) => !value), close: () => setOpen(false) };
}

// One sidebar row: the main pressable and its buttons side by side (never nested), inside a hover
// area. As in Paseo, the buttons take the place of the trailing time on hover; they always show
// on touch screens and when they carry state (a set reminder, an armed archive). A long press, or
// a right-click on the web, runs `onLongPress`.
// `stem`: the x of the line its children hang on (`branch.chat.x` or `branch.sub.x`), when it has children listed; the
// line then starts under this row's dot (`parentStem`).
// `checked`: set in selection mode, where the row is a checkbox instead of a button.
export function RowShell({ selected, checked, grandchild, twoLine, actionRows = 1, label, onPress, onLongPress, main, trailing, keepTrailing = false, actions, showActions, disabled, rowRef, onHover, stem, dim = false, shared }: { selected: boolean; checked?: boolean; twoLine?: boolean; actionRows?: number; label: string; onPress(): void; onLongPress?(): void; main: ReactNode; trailing?: ReactNode; keepTrailing?: boolean; actions?: ReactNode; showActions?: boolean; disabled?: boolean; rowRef?: RefObject<View | null>; onHover?(on: boolean): void; grandchild?: boolean; stem?: number; dim?: boolean; shared: Shared }) {
  const { styles } = shared;
  const key = useId();
  const hovered = useHovered(shared.hover, key);
  useEffect(() => {
    onHover?.(hovered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hovered]);
  const own = useRef<View>(null);
  const root = rowRef ?? own;
  // Keyboard focus inside the row shows its buttons as hover does, so Tab reaches Pin, Archive and the Actions menu.
  const focused = useFocusWithin(root);
  const actionsShown = !!actions && (hovered || focused || showActions || TOUCH);
  // Hover shows the buttons, so the row reserves their height and does not jump. Touch screens show them always, so there is
  // nothing to reserve: the row takes its content's height.
  const stableHeight = actionRows > 1 && !TOUCH ? actionRows * 24 + 4 : undefined;
  // Right-click opens the same menu as a long press. React Native Web forwards `onContextMenu`
  // but its Pressable never maps a mouse right-click to `onLongPress`, and React Native's types
  // do not list the prop, so it is passed untyped and on the web only.
  const contextMenu = onLongPress && Platform.OS === "web" ? { onContextMenu: (event: { preventDefault(): void }) => (event.preventDefault(), onLongPress()) } : {};
  return (
    // A plain View, not a Pressable: on web a Pressable becomes a Tab stop even when told not to.
    <View ref={root} onPointerMove={() => shared.hover.mark(key)} style={[styles.row, grandchild ? styles.grandchild : null, stableHeight ? { minHeight: stableHeight } : null, selected ? styles.selected : hovered ? styles.hovered : null]}>
      <Pressable accessibilityRole={disabled ? "text" : checked !== undefined ? "checkbox" : "button"} accessibilityState={checked !== undefined ? { checked } : { selected }} accessibilityLabel={label} disabled={disabled} onPress={onPress} onLongPress={onLongPress} style={[styles.rowMain, twoLine ? styles.twoLine : null, stableHeight ? { minHeight: stableHeight } : null]} {...contextMenu}><MutedContent.Provider value={dim && !hovered && !focused ? styles.muting : null}>
        {main}
        {actionsShown && !keepTrailing ? null : trailing}
      </MutedContent.Provider></Pressable>
      {actionsShown ? <View style={[styles.actions, twoLine ? { alignSelf: "flex-start", paddingTop: 4 } : null]}>{actions}</View> : null}
      {stem !== undefined && styles.branch.shown ? <View pointerEvents="none" style={[styles.branchDown, parentStem({ x: stem, inset: styles.row.marginHorizontal, dotFromTop: twoLine ? styles.twoLine.paddingVertical + STATUS_LINE / 2 : null })]} /> : null}
    </View>
  );
}


// The height of the line the status mark sits on (a two-line row's title line).
const STATUS_LINE = 20;
// One visual owner for main rows and their smaller, less opaque nested rows.
export function StatusMark({ indicator, branch = false, shared, reason, enteredAt }: { indicator: Indicator; branch?: boolean; shared: Shared; reason?: string | null; enteredAt?: string | null }) {
  return <MutedMark status><SidebarStatusMark indicator={indicator} nested={branch} colors={shared.props.theme.colors} now={+shared.now} reason={reason} enteredAt={enteredAt} /></MutedMark>;
}

// Pulsing placeholder rows until the first workspace list arrives.
function LoadingRows({ shared }: { shared: Shared }) {
  const pulse = usePulse(true);
  const { styles, props } = shared;
  const fill = props.theme.colors.surface2;
  return (
    <Animated.View accessibilityLabel="Loading" style={{ opacity: pulse, paddingTop: 8 }}>
      {[72, 50, 64, 42, 58].map((width) => (
        <View key={width} style={styles.row}>
          <View style={[styles.rowMain, { gap: 8 }]}>
            <View style={styles.iconColumn}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fill }} />
            </View>
            <View style={{ height: 10, borderRadius: 5, width: `${width}%`, backgroundColor: fill }} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

// "Show more" and "Show less" under a group or a workspace's chats.
function MoreRow({ label, spoken, icon, count, child, grandchild, onPress, shared }: { label: string; spoken: string; icon: string; count?: number; child?: boolean; grandchild?: boolean; onPress(): void; shared: Shared }) {
  const { styles, props } = shared;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.more, child || grandchild ? { paddingLeft: grandchild ? styles.grandchild.paddingLeft : styles.row.paddingLeft, minHeight: TOUCH ? 40 : 28 } : null, pressed || hovered ? styles.hovered : null]}>
      <View style={[styles.iconColumn, grandchild ? { width: styles.slot.width } : child ? { width: TILE_SIZE } : null]}><Icon name={icon} size={child || grandchild ? 12 : 14} color={props.theme.colors.foregroundMuted} /></View>
      <Text style={styles.moreText}>{label}</Text>
      {count ? <Text style={styles.count}>{count}</Text> : null}
    </Pressable>
  );
}

// A task link holds a bare workspace or chat id, which names one on the task document's own host.
// So tasks, reminders and their lookups apply only to that host's rows; until it is known, to none.
function linksTasks(shared: Shared, hostId: string): boolean {
  return shared.taskHost !== null && hostId === shared.taskHost;
}

// Why a row offers no reminders or tasks: its host is not the task document's, or that host is not known yet (it stays
// unknown if the host list cannot be read), which says nothing about where the row is.
function unlinkedHint(shared: Shared): string {
  return shared.taskHost === null ? "Unavailable" : "Other host";
}

// When a reminder is due, as a date and time ("Mon 15 Dec, 09:00"), and how long ago once it has passed.
function reminderWhen(reminder: Reminder, now: Date): string {
  const at = new Date(reminder.at);
  const when = at.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return isDue(reminder, now) ? `${when} (${formatDue(reminder, now)})` : when;
}

// The row's hover card, below its state and runtime: where the workspace is and what it holds, each line only when it has
// something to say. The Info button opens the full details.
function HoverFacts({ workspace, info, chats, subAgents, running, now, shared }: { workspace: { project: string; branch: string | null; directory: string; diff: { additions: number; deletions: number } | null; labels: readonly string[]; createdAt: string | null; lastPrompt: string | null }; info: HostWorkspace | null; chats: number; subAgents: number; running: number; now: Date; shared: Shared }) {
  const { t } = shared;
  const ready = info && info !== "loading" ? info : null;
  const pr = ready?.pullRequest ?? null;
  const sync = ready ? [ready.ahead ? `${ready.ahead} to push` : "", ready.behind ? `${ready.behind} to pull` : ""].filter(Boolean).join(", ") : "";
  const diff = workspace.diff && workspace.diff.additions + workspace.diff.deletions > 0 ? `+${workspace.diff.additions} −${workspace.diff.deletions}` : "";
  const ago = (at: string | null) => (at ? formatElapsed(at, now) : null);
  const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
  const lines: [string, string][] = [];
  lines.push(["Project", workspace.project]);
  if (workspace.branch) lines.push(["Branch", [workspace.branch, ready?.dirty ? "uncommitted changes" : "", sync, diff].filter(Boolean).join(" · ")]);
  if (pr) lines.push(["Pull request", `${pr.number ? `#${pr.number} ` : ""}${pr.state}${pr.checks !== "none" ? ` · ${CHECKS_TEXT[pr.checks]}` : ""}`]);
  if (chats) lines.push(["Chats", [plural(chats, "chat"), subAgents ? plural(subAgents, "sub-agent") : "", running ? `${running} running` : ""].filter(Boolean).join(" · ")]);
  if (ready?.services.length) lines.push(["Services", ready.services.map((service) => `${service.name}${service.port ? `:${service.port}` : ""}`).join(", ")]);
  if (workspace.labels.length) lines.push(["Labels", workspace.labels.join(", ")]);
  const prompted = ago(workspace.lastPrompt), created = ago(workspace.createdAt);
  if (prompted || created) lines.push(["Activity", [prompted ? `last prompt ${prompted === "now" ? "just now" : `${prompted} ago`}` : "", created ? `created ${created === "now" ? "just now" : `${created} ago`}` : ""].filter(Boolean).join(" · ")]);
  lines.push(["Folder", workspace.directory]);
  return <View testID="workspace-hover-facts" style={{ gap: 4, paddingTop: 4 }}>
    {lines.map(([label, value]) => <DetailFact key={label} t={t} label={label} value={value} />)}
  </View>;
}

// A reminder with its task's title.
type TitledReminder = Reminder & { title: string };

// A row's reminder before its time on the first line: a small alarm, orange once due. Its details are in the row's hover card;
// the alarm itself has no hover. On a muted row a due reminder keeps its colour.
function ReminderMark({ reminder, now, shared }: { reminder: TitledReminder | null; now: Date; shared: Shared }) {
  if (!reminder) return null;
  const due = isDue(reminder, now), c = shared.props.theme.colors;
  const mark = <View testID="morphise-reminder-mark" accessibilityLabel={due ? "Reminder due" : "Reminder set"} style={{ flexShrink: 0, justifyContent: "center" }}><Icon name="AlarmClock" size={11} color={due ? REMINDER_DUE : c.foregroundMuted} /></View>;
  return due ? <Unmuted>{mark}</Unmuted> : <MutedMark>{mark}</MutedMark>;
}

// A chat row's reminder button, shown on hover. Touch screens have no hover, so there a long press on the row opens the same
// picker and the row keeps its time.
function RemindButton({ chat, label, onPress, shared }: { chat: AgentRef; label: string; onPress(): void; shared: Shared }) {
  const { t, now } = shared;
  if (!linksTasks(shared, chat.hostId)) return <IconButton t={t} size="sm" icon="AlarmClock" label={shared.taskHost === null ? "Reminders are not available yet" : `Reminders are for this host's chats only; ${label} is on another host`} disabled onPress={onPress} />;
  const reminder = shared.chatReminders.get(chat.id);
  const tone = reminder ? (isDue(reminder, now) ? t.c.statusWarning : t.c.accent) : undefined;
  return <IconButton t={t} size="sm" icon="AlarmClock" tone={tone} label={reminder ? `Reminder for ${label}: ${formatDue(reminder, now)}. Change it` : `Remind me about ${label}`} onPress={onPress} />;
}

function InlinePicker({ target, title, onDone, shared }: { target: ReminderTarget; title: string; onDone(): void; shared: Shared }) {
  return (
    <View style={{ marginHorizontal: 8, marginTop: 2, marginBottom: 6, padding: 8, borderWidth: 1, borderRadius: radius.lg, borderColor: shared.t.c.border, backgroundColor: shared.t.c.surface1 }}>
      <ReminderPicker deps={shared.picker} target={target} title={title} theme={shared.props.theme} compact={shared.t.compact} embedded onDone={onDone} onCancel={onDone} />
    </View>
  );
}

function previewText(preview: NonNullable<ReturnType<typeof useSidebarMessage>>) {
  if (preview.status === "loading") return "Loading latest message…";
  if (preview.status === "failed") return "Message preview unavailable";
  return preview.text ?? "No recent message in this chat";
}

function SubAgentIcon({ provider, hostId, indicator, reason, shared }: { provider: string; hostId: string; indicator: Indicator; reason?: string | null; shared: Shared }) {
  const colors = shared.props.theme.colors, dot = statusDot(indicator);
  const explanation = `Provider: ${provider}. ${statusTooltip(indicator, reason, undefined, +shared.now)}`;
  const tooltip = useTooltip(explanation, colors);
  return <View ref={tooltip} testID="morphise-subagent-icon" accessibilityLabel={explanation} style={{ width: TILE_SIZE, height: TILE_SIZE, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <MutedMark><ProviderIcon provider={provider} hostId={hostId} size={12} color={providerIconColor(provider, colors.foreground)} /></MutedMark>
    {dot ? <View pointerEvents="none" style={{ position: "absolute", right: 0, bottom: 0 }}><MutedMark status><StatusSpinner dot={dot.dot} spin={dot.spin} colors={colors} size={TILE_BADGE_SIZE} stroke={1.5} halo={{ width: 2, color: colors.surface2 }} testID={`morphise-status-dot-${dot.dot}`} /></MutedMark></View> : null}
  </View>;
}

// A chat listed under its workspace, or a sub-agent under its chat (`sub`). Only the open one is
// highlighted.
function AgentRow({ reference, sub, subs = [], shared }: { reference: AgentRef; sub?: boolean; subs?: readonly AgentRef[]; shared: Shared }) {
  const { props, styles, now } = shared;
  const chat = useAgent(reference, (item) => ({ name: chatName(item), indicator: chatIndicator(item), workspaceId: item.workspaceId, last: item.lastActivityAt, title: item.title, bot: isBotChat(item.metadata), provider: item.provider }));
  const selected = props.active.agent?.key === reference.key;
  const source = useChatSource(sub ? null : reference, { title: chat?.title ?? null, bot: chat?.bot ?? false, ownBranch: false });
  const remind = useRemindToggle();
  const attention = shared.attentionOf(reference.hostId);
  const listedSubs = new Set(sub ? [] : listedSubAgents(reference.key, subs, shared.listing).rows.map((agent) => agent.key));
  // Sub-agents of this chat blocked on the user (permission or failed).
  const waiting = waitingChildren(attention, reference.id);
  if (!chat) return null;
  const indicator = resolvedChatIndicator(chat.indicator, attention, reference.id, shared.attentionOf.asks(reference.hostId, reference.id));
  const elapsed = shared.shows.lastActivity ? sidebarTime(indicator, null, chat.last, now, false) : null;
  const chatReminder = !sub && linksTasks(shared, reference.hostId) ? shared.chatReminders.get(reference.id) ?? null : null;
  // With muting on, nested chats follow the same rule as the rows above them: only the open chat and the chat holding the open
  // sub-agent stay at full colour; every other listed chat is muted (faded, and monochrome on web) until hovered or focused.
  const onActivePath = styles.muteInactive && (selected || (!sub && subs.some((child) => child.key === props.active.agent?.key)));
  return (
    <View>
      <RowShell
        grandchild={sub}
        stem={!sub && listedSubs.size > 0 && !remind.open ? styles.branch.sub.x : undefined}
        selected={selected}
        dim={styles.muteInactive && !onActivePath}
        label={`Open chat ${chat.name}, ${STATUS_TITLES[indicator]}${waiting && !sub ? `, ${waiting} sub-agents waiting on you` : ""}`}
        onPress={() => props.navigation.openAgent(reference)}
        onLongPress={linksTasks(shared, reference.hostId) ? remind.toggle : undefined}
        showActions={linksTasks(shared, reference.hostId) && shared.chatReminders.has(reference.id)}
        main={
          <>
            {sub ? <SubAgentIcon provider={chat.provider} hostId={reference.hostId} indicator={indicator} shared={shared} reason={attention.get(reference.id)?.error || attention.get(reference.id)?.permission?.title} /> : (
              <MutedMark status>
                <SourceTile source={source} status={{ indicator, reason: attention.get(reference.id)?.error || attention.get(reference.id)?.permission?.title, now: +now }} colors={props.theme.colors} providerMark={
                  <View pointerEvents="none" testID={`morphise-chat-provider-${chat.provider}`} accessibilityLabel={`Provider: ${chat.provider}`}>
                    <MutedMark alreadyFaded><ProviderIcon provider={chat.provider} hostId={reference.hostId} size={TILE_BADGE_SIZE} color={providerIconColor(chat.provider, props.theme.colors.foreground)} /></MutedMark>
                  </View>
                } />
              </MutedMark>
            )}
            <View style={[styles.line, { flex: 1, minWidth: 0, minHeight: TILE_SIZE, bottom: 1 }]}>
              <Text style={[styles.childLabel, selected || onActivePath ? { color: props.theme.colors.foreground } : null, indicator === "attention" ? { fontWeight: "600", color: props.theme.colors.foreground } : null]} numberOfLines={1}>
                {chat.name}
              </Text>
              <DraftMark agent={reference} color={props.theme.colors.foregroundMuted} />
              {indicator === "attention" ? <Text style={styles.newBadge}>New</Text> : null}
              {waiting && !sub ? (
                <Text accessibilityLabel={`${waiting} sub-agents waiting on you`} style={[styles.meta, { color: props.theme.colors.statusWarning }]}>
                  {waiting} waiting
                </Text>
              ) : null}
            </View>
          </>
        }
        trailing={elapsed || chatReminder ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0, minHeight: TILE_SIZE }}>
            <ReminderMark reminder={chatReminder} now={now} shared={shared} />
            {elapsed ? <Text style={[styles.time, styles.timeColumn, selected || onActivePath ? { color: props.theme.colors.foreground } : null]}>{elapsed}</Text> : null}
          </View>
        ) : null}
        actions={TOUCH ? undefined : <RemindButton chat={reference}label={chat.name} onPress={remind.toggle} shared={shared} />}
        shared={shared}
      />
      {remind.open ? <InlinePicker target={{ kind: "chat", agentId: reference.id, workspaceId: chat.workspaceId, title: chat.name }} title={chat.name} onDone={remind.close} shared={shared} /> : null}
      {!sub && subs.length > 0 ? <SubAgents parent={reference} subs={subs} shared={shared} /> : null}
    </View>
  );
}

// One row (with what hangs under it) on its parent's line. Drawn after the row, so the open row's highlight never hides
// the line: every row's line reaches its status slot, the last with a corner (rounded or square, per Line corners), the rest with a tee
// (`branchSegments`).
function Branch({ x, to, middle, last, children, shared }: { x: number; to: number; middle: number; last: boolean; children: ReactNode; shared: Shared }) {
  const { styles } = shared;
  return (
    <View>
      {children}
      {(styles.branch.shown ? branchSegments({ x, to, middle }, last) : []).map((segment) => (
        <View
          key={segment.kind}
          pointerEvents="none"
          style={
            segment.kind === "turn"
              ? [styles.branchTurn, { left: segment.left, width: segment.width, height: segment.height }]
              : segment.kind === "tee"
                ? [styles.branchTee, { left: segment.left, top: segment.top, width: segment.width }]
                : [styles.branchDown, { left: segment.left }]
          }
        />
      ))}
    </View>
  );
}

// A chat's sub-agents, latest first: the first few (5 unless changed), then Show more, or only the
// open one when the view shows just that. The open sub-agent stays listed past the limit.
function SubAgents({ parent, subs, shared }: { parent: AgentRef; subs: readonly AgentRef[]; shared: Shared }) {
  const { styles } = shared;
  const key = `subs:${parent.key}`;
  const limit = SUB_AGENT_ROWS;
  const expanded = shared.isExpanded(key);
  const { rows, hidden } = listedSubAgents(parent.key, subs, shared.listing);
  if (rows.length === 0) return null;
  return (
    <View>
      {hangOn(
        styles.branch.sub,
        rows.map((agent) => [agent.key, false, <AgentRow reference={agent} sub shared={shared} />]),
        [
          hidden > 0 ? ["more", true, <MoreRow grandchild icon="ChevronDown" label="Show more" spoken={`Show ${hidden} more sub-agents`} count={hidden} onPress={() => shared.setExpanded(key, true)} shared={shared} />] : null,
          expanded && subs.length > limit ? ["less", true, <MoreRow grandchild icon="ChevronUp" label="Show less" spoken="Show fewer sub-agents" onPress={() => shared.setExpanded(key, false)} shared={shared} />] : null,
        ],
        shared,
      )}
    </View>
  );
}

// Rows and the Show more / Show less rows after them, each on the line; the last one listed takes the turn. A Show
// row (`true`) is shorter than a chat row, so its turn meets it at its own middle.
type Hung = readonly [key: string, short: boolean, row: ReactNode];
function hangOn(place: { x: number; to: number; middle: number }, rows: readonly Hung[], extra: readonly (Hung | null)[], shared: Shared) {
  const all = [...rows, ...extra.filter((item): item is Hung => item !== null)];
  return all.map(([key, short, row], index) => (
    <Branch key={key} x={place.x} to={place.to} middle={short ? shared.styles.branch.more : place.middle} last={index === all.length - 1} shared={shared}>
      {row}
    </Branch>
  ));
}

// Rows and the Show more / Show less rows after them, with no line.
function plainRows(rows: readonly Hung[], extra: readonly (Hung | null)[]) {
  return [...rows, ...extra.filter((item): item is Hung => item !== null)].map(([key, , row]) => <Fragment key={key}>{row}</Fragment>);
}

// A workspace's chats, latest first: the first few (5 unless changed), then Show more. The chat
// holding the open agent (`openKey`) stays listed past the limit.
function WorkspaceChats({ workspaceKey, chats, subsOf, openKey, shared }: { workspaceKey: string; chats: readonly AgentRef[]; subsOf: ReadonlyMap<string, readonly AgentRef[]>; openKey: string | null; shared: Shared }) {
  const { styles } = shared;
  const key = `chats:${workspaceKey}`;
  const limit = DEFAULT_CHAT_ROWS;
  const expanded = shared.isExpanded(key);
  const { rows, hidden } = listedTopChats(workspaceKey, chats, shared.listing, openKey);
  return (
    <View>
      {plainRows(
        rows.map((chat) => [chat.key, false, <AgentRow reference={chat} subs={subsOf.get(chat.id) ?? []} shared={shared} />]),
        [
          hidden > 0 ? ["more", true, <MoreRow child icon="ChevronDown" label="Show more" spoken={`Show ${hidden} more chats`} count={hidden} onPress={() => shared.setExpanded(key, true)} shared={shared} />] : null,
          expanded && chats.length > limit ? ["less", true, <MoreRow child icon="ChevronUp" label="Show less" spoken="Show fewer chats" onPress={() => shared.setExpanded(key, false)} shared={shared} />] : null,
        ],
      )}
    </View>
  );
}

function RowAction({ icon, label, onPress, shared }: { icon: string; label: string; onPress(): void; shared: Shared }) {
  return <IconButton t={shared.t} size="sm" icon={icon} label={label} onPress={onPress} />;
}

// The bar under the list in selection mode: what is selected, and actions on all of it at once.
function BulkBar({ shown, shared }: { shown: ReadonlyMap<string, WorkspaceRef>; shared: Shared }) {
  const { t, styles } = shared;
  const paseo = usePaseo();
  const toast = useToast();
  // Only rows still listed: archived, vanished or filtered-out workspaces drop out of the selection.
  const known = (reference: WorkspaceRef) => {
    const info = shared.infoOf(reference);
    return info === "loading" ? null : info;
  };
  const selected = useValue(viewUi).selected.flatMap((key) => {
    const reference = shown.get(key);
    return reference && known(reference)?.open !== false ? [reference] : [];
  });
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const anchor = useRef<View>(null);
  useEffect(() => {
    if (!confirmArchive) return;
    const timer = setTimeout(() => setConfirmArchive(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmArchive]);
  const finish = () => viewUi.set({ ...viewUi.get(), selecting: false, selected: [] });
  // Runs one action on every selected workspace and reports how many failed, not just the first.
  const each = async (what: string, references: readonly WorkspaceRef[], run: (workspace: ReturnType<typeof paseo.workspaces.ref>, reference: WorkspaceRef) => Promise<unknown>) => {
    const results = await Promise.allSettled(references.map((reference) => run(paseo.workspaces.ref(reference), reference)));
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed) toast.error(`Could not ${what} ${failed} of ${references.length} workspaces`);
    return failed === 0;
  };
  // Archiving deletes a Paseo worktree's folder, so the confirm step names those with work at stake:
  // uncommitted, unpushed, or not known yet.
  const atRisk = selected.filter((reference) => atRiskOfArchive(shared.infoOf(reference))).length;
  const allPinned = selected.length > 0 && selected.every((reference) => known(reference)?.pinned);
  // Marks skip workspaces that need the user, as the row menu does, and ones not loaded yet.
  const markable = selected.filter((reference) => markableDone(shared.infoOf(reference)));
  const labels = shared.labels;
  const allHave = (label: string) => selected.length > 0 && selected.every((reference) => known(reference)?.labels.includes(label));
  // Workspaces Paseo kept open because archiving would lose work: they stay selected, and the bar offers Archive anyway.
  const [blocked, setBlocked] = useState<readonly WorkspaceRef[]>([]);
  const runArchive = (references: readonly WorkspaceRef[], force: boolean) => {
    const kept: WorkspaceRef[] = [];
    void each("archive", references, (workspace, reference) =>
      workspace.archive({ force }).then((result) => {
        const outcome = archiveOutcome(result);
        if (outcome.kind === "failed") throw new Error(outcome.error);
        if (outcome.kind === "blocked") kept.push(reference);
      }),
    ).then((ok) => {
      setBlocked(kept);
      if (kept.length) {
        viewUi.set({ ...viewUi.get(), selected: kept.map((reference) => reference.key) });
        toast.show(`Paseo kept ${kept.length} of ${references.length} open: archiving would lose work. Archive anyway, or archive one from its menu to see why.`, { variant: "warning" });
      } else if (ok) finish();
    });
  };
  const archive = () => {
    if (!confirmArchive) return setConfirmArchive(true);
    setConfirmArchive(false);
    runArchive(selected, false);
  };
  const keptSelected = blocked.length > 0 && selected.length > 0 && selected.every((reference) => blocked.some((kept) => kept.key === reference.key));
  const markDone = () => {
    const skipped = selected.length - markable.length;
    void each("mark", markable, (workspace, reference) => workspace.setMetadata({ [MARK_KEY]: { kind: "done", at: new Date().toISOString(), since: known(reference)?.statusEnteredAt ?? null } })).then((ok) => {
      if (skipped) toast.show(`Skipped ${skipped} that ${skipped === 1 ? "needs" : "need"} you (permission or failed) or ${skipped === 1 ? "is" : "are"} still loading`);
      if (ok) finish();
    });
  };
  const toggleLabel = (label: string) => {
    const assigned = !allHave(label);
    void each("label", selected, (workspace) => workspace.setLabel(label, { assigned }));
  };
  const createLabel = () => {
    const label = newLabel.trim();
    setNewLabel("");
    if (label) void each("label", selected, (workspace) => workspace.setLabel(label, { assigned: true }));
  };
  return (
    <View ref={anchor} style={styles.bulk}>
      <Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>
        {selected.length} selected
      </Text>
      <IconButton t={t} size="sm" icon={allPinned ? "PinOff" : "Pin"} label={allPinned ? "Unpin the selected workspaces" : "Pin the selected workspaces"} disabled={!selected.length} onPress={() => void each(allPinned ? "unpin" : "pin", selected, (workspace) => workspace.setPinned(!allPinned))} />
      <IconButton t={t} size="sm" icon="CircleCheck" label="Mark the selected workspaces done" disabled={!markable.length} onPress={markDone} />
      <IconButton t={t} size="sm" icon="Tag" label="Label the selected workspaces" disabled={!selected.length} onPress={() => setLabelsOpen(!labelsOpen)} />
      {keptSelected ? (
        <Button t={t} variant="danger" label={`Archive ${selected.length} anyway`} accessibilityLabel={`Archive ${selected.length} workspaces anyway; Paseo kept them open because archiving loses work`} onPress={() => runArchive(selected, true)} size="sm" />
      ) : confirmArchive ? (
        <Button
          t={t}
          variant="danger"
          label={atRisk ? `Press again to archive · ${atRisk} with local work` : "Press again to archive"}
          accessibilityLabel={`Press again to archive ${selected.length} workspaces${atRisk ? `; ${atRisk} have uncommitted, unpushed or unknown changes that archiving deletes` : ""}`}
          onPress={archive}
          size="sm"
        />
      ) : (
        <IconButton t={t} size="sm" icon="Archive" label="Archive the selected workspaces" disabled={!selected.length} onPress={archive} />
      )}
      <IconButton t={t} size="sm" icon="X" label="Stop selecting" onPress={finish} />
      <Dropdown t={t} open={labelsOpen} onClose={() => setLabelsOpen(false)} anchor={anchor} width={260}>
        {labels.map((label) => (
          <MenuItem key={label} t={t} role="checkbox" icon="Tag" label={label} checked={allHave(label)} onPress={() => toggleLabel(label)} />
        ))}
        <View style={{ padding: 4 }}>
          <Field t={t} plain icon="Plus" value={newLabel} onChangeText={setNewLabel} onSubmit={createLabel} placeholder="Create label" accessibilityLabel="Create a label for the selected workspaces" />
        </View>
      </Dropdown>
    </View>
  );
}

// A task whose reminder is due, listed at the top of the view. Tapping opens the task in Workbench, Tasks; a task with
// a chat also has a button for the chat.
function ReminderRow({ entry, chat, shared }: { entry: AlertEntry; chat: AgentRef | null; shared: Shared }) {
  const { props, styles, now } = shared;
  const due = formatDue(entry.reminder, now);
  // Closes the drawer on phones, as Paseo's own navigation from the view does.
  const openTask = () => {
    shared.openTask(entry.taskId);
    props.dismiss();
  };
  const warning = props.theme.colors.statusWarning;
  // Two lines, as workspace rows: the title gets the row's width, and when it is due (with the reminder's note) goes under it.
  return (
    <RowShell
      selected={false}
      showActions
      twoLine
      label={`Open the task ${entry.title}, reminder ${due}`}
      onPress={openTask}
      main={
        <>
          <View style={[styles.slot, { height: 20 }]}>
            <Icon name="AlarmClock" size={14} color={warning} />
          </View>
          <View style={styles.lines}>
            <View style={styles.line}>
              <Text style={styles.label} numberOfLines={1}>
                {entry.title}
              </Text>
            </View>
            <View style={styles.subLine}>
              <Text style={[styles.meta, { color: warning, flexShrink: 0 }]} numberOfLines={1}>
                {due}
              </Text>
              {entry.reminder.note ? (
                <Text style={styles.meta} numberOfLines={1}>
                  {entry.reminder.note}
                </Text>
              ) : null}
            </View>
          </View>
        </>
      }
      actions={
        <>
          {chat ? <RowAction icon="MessageSquare" label={`Open the chat for ${entry.title}`} onPress={() => props.navigation.openAgent(chat)} shared={shared} /> : null}
          <RowAction icon="Clock" label={`Remind me about ${entry.title} again in 15 minutes`} onPress={() => shared.later(entry.taskId, 15)} shared={shared} />
          <RowAction icon="Check" label={`Mark the reminder for ${entry.title} done`} onPress={() => shared.done(entry.taskId)} shared={shared} />
        </>
      }
      shared={shared}
    />
  );
}

// A home after the name of a project's main checkout, so it is not taken for a worktree; sized with the row's meta text.
function MainCheckoutMark({ testID, shared }: { testID: string; shared: Shared }) {
  const tooltip = useTooltip(MAIN_CHECKOUT_LABEL, shared.props.theme.colors, false, true);
  const size = (shared.styles.meta as { fontSize?: number }).fontSize ?? 12;
  return (
    <View ref={tooltip} testID={testID} accessibilityLabel={MAIN_CHECKOUT_LABEL} style={{ flexShrink: 0 }}>
      <Icon name="House" size={size - 1} color={shared.props.theme.colors.foregroundMuted} />
    </View>
  );
}

// A small icon and text on a row's second line or in the hover card.
function Meta({ icon, text, color, shared }: { icon?: string; text: string; color?: string; shared: Shared }) {
  const tooltip = useTooltip(text, shared.props.theme.colors, false, true);
  const muted = (shared.styles.meta as { color?: string }).color ?? shared.props.theme.colors.foregroundMuted;
  return (
    <View ref={tooltip} accessibilityLabel={text} style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }}>
      {icon ? <Icon name={icon} size={11} color={color ?? muted} /> : null}
      <Text style={[shared.styles.meta, shared.workspaceText ? { color: shared.workspaceText } : color ? { color } : null]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

// Commits to push and to pull, each as an arrow and its count (up: ahead of the upstream, down: behind it); kept together, and the
// branch name yields width before them.
function AheadBehind({ ahead, behind, shared }: { ahead: number; behind: number; shared: Shared }) {
  const c = shared.props.theme.colors;
  const push = shared.workspaceText ?? statusColor(c, "running"), pull = shared.workspaceText ?? c.statusWarning;
  return (
    <View accessibilityLabel={`${ahead} commits to push, ${behind} to pull`} style={{ flexDirection: "row", alignItems: "center", gap: GIT_GAP, flexShrink: 0 }}>
      {ahead ? <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}><Icon name="ArrowUp" size={11} color={push} /><Text style={[shared.styles.meta, { color: push, fontVariant: ["tabular-nums"] }]}>{ahead}</Text></View> : null}
      {behind ? <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}><Icon name="ArrowDown" size={11} color={pull} /><Text style={[shared.styles.meta, { color: pull, fontVariant: ["tabular-nums"] }]}>{behind}</Text></View> : null}
    </View>
  );
}

// Labels, each with its own colour dot (picked by name, as project tiles are).
function LabelsMeta({ labels, shared }: { labels: readonly string[]; shared: Shared }) {
  const tooltip = useTooltip(`Labels: ${labels.join(", ")}`, shared.props.theme.colors, false, true);
  const shown = labels.slice(0, 2);
  return (
    <View ref={tooltip} accessibilityLabel={`Labels: ${labels.join(", ")}`} style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 }}>
      {shown.map((label) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 1, minWidth: 0 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tileColor(label) }} />
          <Text selectable numberOfLines={1} style={[shared.styles.meta, { flex: 1, minWidth: 0 }]}>
            {label}
          </Text>
        </View>
      ))}
      {labels.length > shown.length ? <Text style={shared.styles.meta}>+{labels.length - shown.length}</Text> : null}
    </View>
  );
}

function DiffText({ diff, shared }: { diff: { additions: number; deletions: number }; shared: Shared }) {
  return (
    <Text numberOfLines={1} style={{ fontSize: shared.t.size("sm"), flexShrink: 0 }} accessibilityLabel={`${diff.additions} lines added, ${diff.deletions} removed`}>
      <Text style={shared.styles.added}>+{diff.additions}</Text> <Text style={shared.styles.removed}>-{diff.deletions}</Text>
    </Text>
  );
}

const PR_ICON = { open: "GitPullRequest", draft: "GitPullRequestDraft", merged: "GitMerge", closed: "GitPullRequestClosed" } as const;

function pullRequestColor(colors: Theme["colors"], pr: PullRequestInfo): string {
  return pr.state === "open" ? colors.statusSuccess : pr.state === "closed" ? colors.statusDanger : pr.state === "merged" ? PURPLE : colors.foregroundMuted;
}

function checksColor(colors: Theme["colors"], checks: PullRequestInfo["checks"]): string | null {
  return checks === "success" ? colors.statusSuccess : checks === "pending" ? colors.statusWarning : checks === "failure" ? colors.statusDanger : null;
}

const CHECKS_TEXT = { success: "checks passed", pending: "checks running", failure: "checks failed", none: "no checks" } as const;

const CHECKS_ICON = { success: "CircleCheck", pending: "LoaderCircle", failure: "CircleX" } as const;
// One gap between every item on a row's branch line.
const GIT_GAP = 6;
// The first icon of a row's details line, centred under the source tile and the provider icons above it. With a pull request,
// everything after it keeps the line's one gap, so a number, checks and a branch read evenly spaced.
const LEAD_ICON = 11;
const LEAD_SLOT = { marginLeft: (TILE_SIZE - LEAD_ICON) / 2, flexShrink: 0 } as const;
// With only the branch icon, the icon fills the tile column and the branch name starts under the title and message.
const LEAD_COLUMN = { width: TILE_SIZE, alignItems: "center", flexShrink: 0, marginRight: 8 - GIT_GAP } as const;
const GIT_LINE = 16;

// The pull request at the front of a row's branch line: its state icon in the state's colour and its number, then its CI as an
// icon (a green check when passed, a red cross when failed, a yellow loader while running; none without checks).
// `lead`: the badge starts a row's details line, so its state icon sits in the tile-wide slot under the provider icons.
function PullRequestBadge({ pr, checks, shared, lead = false }: { pr: PullRequestInfo; checks: boolean; shared: Shared; lead?: boolean }) {
  const c = shared.props.theme.colors;
  const ci = checks && pr.checks !== "none" ? pr.checks : null;
  return (
    <View testID="pull-request-badge" accessibilityLabel={`Pull request${pr.number ? ` ${pr.number}` : ""}, ${pr.state}${checks ? `, ${CHECKS_TEXT[pr.checks]}` : ""}`} style={{ flexDirection: "row", alignItems: "center", gap: GIT_GAP, flexShrink: 0 }}>
      <View testID="pull-request-state" style={lead ? LEAD_SLOT : undefined}><Icon name={PR_ICON[pr.state]} size={11} color={pullRequestColor(c, pr)} /></View>
      {pr.number ? <Text style={[shared.styles.meta, shared.workspaceText ? { color: shared.workspaceText } : null]}>{pr.number}</Text> : null}
      {ci ? <MutedMark><View testID="pull-request-checks"><Icon name={CHECKS_ICON[ci]} size={11} color={checksColor(c, ci) ?? c.foregroundMuted} /></View></MutedMark> : null}
    </View>
  );
}

function serviceColor(colors: Theme["colors"], service: ServiceInfo): string {
  if (!service.running) return colors.foregroundMuted;
  return service.healthy === false ? colors.statusWarning : colors.statusSuccess;
}

function ServicesMeta({ services, shared }: { services: readonly ServiceInfo[]; shared: Shared }) {
  const tooltip = useTooltip(`Services: ${services.map((service) => `${service.name}${service.port ? `:${service.port}` : ""} ${service.running ? service.healthy === false ? "unhealthy" : "running" : "stopped"}`).join(", ")}`, shared.props.theme.colors, false, true);
  const first = services[0];
  return (
    <View ref={tooltip} accessibilityLabel={`Services: ${services.map((service) => `${service.name} ${service.running ? "running" : "stopped"}`).join(", ")}`} style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: serviceColor(shared.props.theme.colors, first) }} />
      <Text style={shared.styles.meta} numberOfLines={1}>
        {first.name}
        {first.port ? `:${first.port}` : ""}
        {services.length > 1 ? ` +${services.length - 1}` : ""}
      </Text>
    </View>
  );
}

const lastSegment = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? path;

// The card Paseo shows for a hovered workspace: title, changes, host, branch and folder; here also
// the pull request, checks, services and labels. Paseo draws it beside the sidebar; a plugin view
// cannot draw outside its sidebar (the main pane paints over it), so it opens under the row.
function WorkspaceCard({ title, workspace, info, host, shared }: { title: string; workspace: { branch: string | null; diff: { additions: number; deletions: number } | null; directory: string; labels: readonly string[] }; info: WorkspaceInfo | null; host: string | null; shared: Shared }) {
  const c = shared.props.theme.colors;
  const pr = info?.pullRequest ?? null;
  const ahead = info ? `${info.ahead ? ` · ${info.ahead} ${info.ahead === 1 ? "commit" : "commits"} to push` : ""}${info.behind ? ` · ${info.behind} ${info.behind === 1 ? "commit" : "commits"} to pull` : ""}` : "";
  return (
    <View style={{ padding: 6, gap: 6 }}>
      <Text style={shared.t.text.heading}>Workspace</Text>
      {workspace.diff && workspace.diff.additions + workspace.diff.deletions > 0 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Icon name="FileDiff" size={11} color={c.foregroundMuted} />
          <DiffText diff={workspace.diff} shared={shared} />
        </View>
      ) : null}
      {host ? <DetailFact t={shared.t} label="Host" value={host} /> : null}
      <DetailFact t={shared.t} label="Folder" value={workspace.directory} />
      {workspace.branch ? <DetailFact t={shared.t} label="Branch" value={`${workspace.branch}${info?.dirty ? " · uncommitted changes" : ""}${ahead}`} /> : null}
      {pr ? <DetailFact t={shared.t} label="Review" value={`${pr.number ? `#${pr.number} ` : ""}${pr.title || "Pull request"} · ${pr.state}${pr.checks !== "none" ? ` · ${CHECKS_TEXT[pr.checks]}` : ""}`} /> : null}
      {info?.services.map((service) => (
        <View key={service.name} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: serviceColor(c, service) }} />
          <Text style={shared.styles.meta} numberOfLines={1}>
            {service.name}
            {service.port ? `:${service.port}` : ""} {service.running ? (service.healthy === false ? "unhealthy" : "running") : "stopped"}
          </Text>
        </View>
      ))}
      {workspace.labels.length ? <DetailFact t={shared.t} label="Labels" value={workspace.labels.join(", ")} /> : null}
    </View>
  );
}

function workspaceTimestamp(since: string | null, activity: string | null, prompt: string | null, created: string | null, now: Date) {
  return sidebarTimestamp(since, [
    { at: activity, label: "Last activity" },
    { at: prompt, label: "Last prompt" },
    { at: prompt === null ? created : null, label: "Workspace created" },
  ], now, true);
}

// A visiting row represents chats in this section while its workspace belongs to another.
function WorkspaceRow({ reference, visiting = false, completedActivity, shared }: { reference: WorkspaceRef; visiting?: boolean; completedActivity?: string | null; shared: Shared }) {
  const { props, config, now, t, shows } = shared;
  let { styles } = shared;
  const c = props.theme.colors;
  const paseo = usePaseo();
  const toast = useToast();
  const rowRef = useRef<View>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [menu, setMenu] = useState<"actions" | "labels" | "colour" | "blocked" | null>(null);
  // Why Paseo's archive checks kept this workspace open, shown in the menu with Archive anyway.
  const [blockedReasons, setBlockedReasons] = useState<string[]>([]);
  const workspaceDecor: Decoration = shared.groups.doc.decorations.workspaces[reference.key] ?? { color: null, icon: null };
  const [newLabel, setNewLabel] = useState("");
  const [reminding, setReminding] = useState(false);
  const [card, setCard] = useState(false);
  const cardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A rename saves once, though Enter and leaving the field both ask to.
  const renameSaved = useRef(false);
  // An armed "Press again to archive" disarms by itself, so a stray press later cannot archive.
  useEffect(() => {
    if (!confirmArchive) return;
    const timer = setTimeout(() => setConfirmArchive(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmArchive]);
  useEffect(
    () => () => {
      if (cardTimer.current) clearTimeout(cardTimer.current);
    },
    [],
  );
  const workspace = useWorkspace(reference, (item) => ({
    name: workspaceName(item),
    title: rowTitle(config, item),
    indicator: item.indicator,
    branch: item.branch,
    project: projectTitleOf(item),
    projectKey: projectKeyOf(item),
    diff: item.diffStat,
    since: item.statusEnteredAt,
    lastPrompt: item.lastPromptAt,
    createdAt: item.createdAt,
    pinned: item.pinnedAt !== null,
    labels: item.labels,
    directory: item.directory,
    mainCheckout: isMainCheckout(item),
  }));
  const found = shared.infoOf(reference);
  const info = found === "loading" ? null : found;
  const { selecting, selected: selection } = useValue(viewUi);
  const picked = selection.includes(reference.key);
  // Every agent in the workspace, latest first, and each one's parent: chats with their sub-agents
  // under them. The tree is built from all of them, so a sub-agent never loses its parent to a
  // filter; the status filter then picks which chats and sub-agents are listed.
  const inWorkspace = (agent: PluginAgentSnapshot) => agent.workspace.key === reference.key;
  const agents = useAgents({ hosts: [reference.hostId], where: inWorkspace, orderBy: ["lastActivityAt", "desc"] });
  const rootAgents = useAgents({ hosts: [reference.hostId], where: (agent) => inWorkspace(agent) && agent.parentAgentId === null });
  const childAgents = useAgents({ hosts: [reference.hostId], where: (agent) => inWorkspace(agent) && agent.parentAgentId !== null });
  const projectWorkspaces = useWorkspaces({ hosts: [reference.hostId], where: (item) => item.hostId === reference.hostId && projectKeyOf(item) === workspace?.projectKey && item.archivingAt === null });
  const byParent = useAgents({ hosts: [reference.hostId], where: inWorkspace, groupBy: (agent) => agent.parentAgentId ?? TOP_LEVEL });
  const matching = useAgents({ hosts: [reference.hostId], where: (agent) => inWorkspace(agent) && chatMatches(permissionSnapshot(agent, shared.attentionOf), { statuses: shared.statuses, search: "" }) });
  const running = useAgents({ hosts: [reference.hostId], where: (agent) => inWorkspace(agent) && chatIndicator(agent) === "running" });
  const statusGroups = useAgents({ hosts: [reference.hostId], where: inWorkspace, groupBy: agent => statusDot(resolvedChatIndicator(chatIndicator(agent), shared.attentionOf(reference.hostId), agent.id, shared.attentionOf.asks(reference.hostId, agent.id)))?.dot ?? "none" });
  const tree = chatTree(agents, parentsOf(byParent));
  const matchingKeys = new Set(matching.map((agent) => agent.key));
  // A Done or Unread mark speaks for the whole workspace, so all its chats stay with it.
  const marked = !!workspace && markApplies(workspace.indicator, workspace.since, info?.mark ?? null);
  const section = marked ? undefined : shared.section;
  const listedTree = shared.section ? (section ? sectionTree(tree, (key) => section.of.get(key) === section.id) : tree) : shared.statuses.length ? matchingTree(tree, matchingKeys) : tree;
  const chats = listedTree.top;
  // In a Status section (or with a status filter) the row stands for its listed chats, so pressing it opens the latest of them.
  const pressOpens = (section || (!shared.section && shared.statuses.length)) && chats[0] ? chats[0] : null;
  const leadChat = (visiting ? chats[0] : tree.top[0]) ?? null;
  // The workspace's source: its latest top-level chat's (Botwise marks its chats), read from the chat's title, then from its
  // first message; the workspace's own title stands in until a chat exists.
  const latestChat = useAgent(leadChat ?? "", (agent) => ({ key: agent.ref.key, id: agent.id, title: agent.title, bot: isBotChat(agent.metadata), indicator: chatIndicator(agent), last: agent.lastActivityAt })) ?? null;
  const source = useChatSource(latestChat, { title: latestChat?.title || workspace?.title || null, bot: latestChat?.bot ?? false, ownBranch: !!workspace && !workspace.mainCheckout && !!workspace.branch });
  // The providers of the chats listed here, one per chat, most recently active first: in a status section only the chats in
  // that state (one group per chat, titled with its provider).
  const chatProviders = useAgents({ hosts: [reference.hostId], where: inWorkspace, orderBy: ["lastActivityAt", "desc"], groupBy: (agent) => ({ key: agent.id, title: agent.provider }) });
  const listedKeys = new Set(chats.map((chat) => chat.key));
  const providers = chatProviders.filter((group) => group.items.some((chat) => listedKeys.has(chat.key))).slice(0, PROVIDER_STACK_CHATS).map((group) => group.title ?? "");
  const preview = useSidebarMessage(leadChat);
  const asks = useChatLine(shared.chatLines, reference.hostId === shared.taskHost ? leadChat?.id ?? null : null);
  const observed = shared.attentionOf(reference.hostId);
  const leadAttention = visiting && leadChat ? observed.get(leadChat.id) : undefined;
  const reason = visiting ? leadAttention?.error || leadAttention?.permission?.title || null : workspace?.indicator === "needs_input" ? [...observed.values()].find((item) => item.workspaceId === reference.id && item.reason === "permission")?.permission?.title ?? null
    : workspace?.indicator === "failed" ? [...observed.values()].find((item) => item.workspaceId === reference.id && item.reason === "failed")?.error ?? null : null;
  const isOpen = props.active.workspace?.key === reference.key;
  const mark = info?.mark ?? null;
  if (!workspace) return null;
  const indicator = visiting && latestChat ? resolvedChatIndicator(latestChat.indicator, observed, latestChat.id, shared.attentionOf.asks(reference.hostId, latestChat.id))
    : markApplies(workspace.indicator, workspace.since, mark) ? effectiveIndicator(workspace.indicator, workspace.since, mark) : askingIndicator(workspace.indicator, shared.attentionOf.asksIn(reference.key));
  // Screen selection owns row emphasis; background execution and attention only own status indicators.
  const muting = styles.muteInactive && !selecting;
  // In Status sections the chats unfold only in the section that holds the open chat (with no chat open, in the workspace's
  // own section); everywhere else the workspace row stays collapsed and dimmed like any row that is not open.
  const openHere = !section || (props.active.agent ? owningRowKey(listedTree, props.active.agent.key, true) !== null : !visiting);
  const active = isOpen && openHere;
  // A workspace's only chat needs no row of its own; one left by the filter does, since it says which chat it is.
  const chatsShown = isOpen && openHere && listsChats(visiting || tree.top.length > 1 ? "show" : "hide", chats, listedTree.children, shared.listing);
  // Move left padding outside the highlight so icons and branch lines stay in place.
  if (chatsShown) {
    const inset = CHAT_CARD_INSET;
    const { row, grandchild, more } = styles;
    styles = {
      ...styles,
      row: { ...row, marginHorizontal: row.marginHorizontal + inset, paddingLeft: row.paddingLeft - inset },
      grandchild: { ...grandchild, paddingLeft: grandchild.paddingLeft - inset },
      more: { ...more, marginHorizontal: more.marginHorizontal + inset },
    };
  }
  const cardShared = chatsShown ? { ...shared, styles } : shared;
  const workspaceText = muting && active ? c.foreground : undefined;
  if (workspaceText) styles = { ...styles, label: { ...styles.label, color: workspaceText }, meta: { ...styles.meta, color: workspaceText }, time: { ...styles.time, color: workspaceText }, added: { ...styles.added, color: workspaceText }, removed: { ...styles.removed, color: workspaceText } };
  const rowShared = workspaceText ? { ...shared, styles, workspaceText } : cardShared;
  // Marks only offered where they change what the row shows: never on a row that needs the user,
  // no "Mark as done" on a done row, and undoing only a mark that is in force and visible.
  const applies = markApplies(workspace.indicator, workspace.since, mark);
  const markable = workspace.indicator !== "needs_input" && workspace.indicator !== "failed";
  const markedDone = applies && mark.kind === "done" && workspace.indicator !== "done";
  const markedUnread = applies && mark.kind === "unread" && workspace.indicator !== "attention";
  // Exactly one row is highlighted: the open chat or sub-agent when it is listed here, else the
  // workspace. `openChat` is the listed chat that holds it, and stays listed past the limit.
  const openChat = chatsShown ? owningRowKey(listedTree, props.active.agent?.key ?? null, true) : null;
  // An open chat that belongs in another Status section is highlighted there.
  const openKey = props.active.agent?.key;
  const openElsewhere = !!section && openKey !== undefined && agents.some((agent) => agent.key === openKey) && section.of.get(openKey) !== section.id;
  // With no chat open, only the row in the workspace's own section is highlighted.
  const selected = isOpen && openChat === null && !openElsewhere && !(visiting && openKey === undefined);
  const handle = () => paseo.workspaces.ref(reference);
  const closeMenu = () => {
    setMenu(null);
    setNewLabel("");
  };
  const startRename = () => {
    closeMenu();
    renameSaved.current = false;
    setRenaming(workspace.name);
  };
  const rename = () => {
    if (renaming === null || renameSaved.current) return;
    renameSaved.current = true;
    const title = renaming.trim();
    setRenaming(null);
    if (title === workspace.name) return;
    void handle().setTitle(title || null).catch(report(toast, "rename the workspace"));
  };
  // Archiving asks twice: the first press turns the button (or menu item) into "Press again to archive".
  // Paseo may keep it open when archiving would lose work; the menu then lists why and offers Archive anyway.
  const runArchive = (force: boolean) => {
    void handle()
      .archive({ force })
      .then((result) => {
        const outcome = archiveOutcome(result);
        if (outcome.kind === "failed") toast.error(`Could not archive ${workspace.name}: ${outcome.error}`);
        if (outcome.kind === "blocked") {
          setBlockedReasons(outcome.reasons);
          setMenu("blocked");
        }
      }, report(toast, "archive the workspace"));
  };
  const archive = () => {
    if (!confirmArchive) return setConfirmArchive(true);
    setConfirmArchive(false);
    closeMenu();
    runArchive(false);
  };
  const archiveAnyway = () => {
    closeMenu();
    runArchive(true);
  };
  const togglePin = () => {
    closeMenu();
    void handle().setPinned(!workspace.pinned).catch(report(toast, "change the pin"));
  };
  const copy = (text: string, what: string) => {
    closeMenu();
    void copyText(text).then(() => toast.show(`Copied the ${what}`), report(toast, `copy the ${what}`));
  };
  const setLabel = (label: string, assigned: boolean) => void handle().setLabel(label, { assigned }).catch(report(toast, "change the labels"));
  // Morphise's own Done and Unread marks, kept on the workspace so every app shows them.
  const setMark = (kind: "done" | "unread" | null) => {
    closeMenu();
    void handle()
      .setMetadata({ [MARK_KEY]: kind ? { kind, at: new Date().toISOString(), since: workspace.since } : null })
      .catch(report(toast, "mark the workspace"));
  };
  const addTask = () => {
    closeMenu();
    void shared.picker.apply({ kind: "addTask", task: { id: newTaskId(), title: workspace.title, links: { workspaceId: reference.id } } }).then(() => toast.show(`Added "${workspace.title}" to tasks`), report(toast, "add the task"));
  };
  const createLabel = () => {
    const label = newLabel.trim();
    setNewLabel("");
    if (label && !workspace.labels.includes(label)) setLabel(label, true);
  };
  const hover = (on: boolean) => {
    if (cardTimer.current) clearTimeout(cardTimer.current);
    cardTimer.current = null;
    if (!on) return setCard(false);
    if (!TOUCH && !selecting) cardTimer.current = setTimeout(() => setCard(true), 600);
  };

  // While renaming, the row becomes a field; its chats stay where they are.
  const renameField =
    renaming === null ? null : (
      <View style={{ marginHorizontal: 8, paddingVertical: 2 }}>
        <Field t={t} plain autoFocus value={renaming} onChangeText={setRenaming} onSubmit={rename} onBlur={rename} accessibilityLabel={`New name for ${workspace.name}`} placeholder="Workspace name" />
      </View>
    );
  // Running/asking states show genuine duration; settled rows label observed activity age.
  const timestamp = visiting
    ? workspaceTimestamp(null, completedActivity === undefined ? latestChat?.last ?? null : completedActivity, null, null, now)
    : workspaceTimestamp(applies ? null : workspace.since, info?.lastActive ?? null, workspace.lastPrompt, workspace.createdAt, now);
  const elapsed = shows.lastActivity ? timestamp?.elapsed ?? null : null;
  const linked = linksTasks(shared, reference.hostId);
  const reminder = linked ? shared.workspaceReminders.get(reference.id) ?? null : null;
  // The workspace's own reminder (not one of its chats'), which Remind me edits.
  const ownTask = linked ? workspaceTask(tasksOf(shared.picker.tasks.get()), reference.id) : null;
  const ownReminder = ownTask?.reminder ?? null;
  const host = shared.hosts.find((item) => item.serverId === reference.hostId)?.label ?? null;
  const pr = shows.pullRequest ? info?.pullRequest ?? null : null;
  const changes = workspace.diff && workspace.diff.additions + workspace.diff.deletions > 0 ? workspace.diff : null;
  const twoLine = true;
  const meaning = semanticLine(indicator, reason);
  const latest = twoLine && preview ? previewText(preview) : null;
  const line = twoLine ? rowLine(indicator, reason, asks, latest) : null;

  // Second-line details, in Paseo's Display order. A row inside its project group never repeats
  // the project's name; the host shows only when there is more than one.
  const details: ReactNode[] = [];
  const branchShown = shows.branch && workspace.branch;
  // The line leads with the pull request when there is one, else a branch icon. Uncommitted changes show as an amber pen just
  // before the branch name; the name keeps its own colour.
  const dirtyMark = info?.dirty ? <View testID="uncommitted-changes" accessibilityLabel="Uncommitted changes" style={{ flexShrink: 0 }}><Icon name="FilePen" size={11} color={c.statusWarning} /></View> : null;
   if (pr || branchShown || shows.branch && info && (info.ahead || info.behind)) details.push(<View key="git" testID={`workspace-git-${reference.key}`} style={{ flexDirection: "row", alignItems: "center", gap: GIT_GAP, minWidth: 0, maxWidth: "100%" }}>{pr ? <PullRequestBadge pr={pr} checks={shows.checks} shared={rowShared} lead /> : branchShown ? <View testID="branch-icon" accessibilityLabel="Branch" style={LEAD_COLUMN}><Icon name="GitBranch" size={11} color={(rowShared.styles.meta as { color?: string }).color ?? c.foregroundMuted} /></View> : null}{branchShown ? dirtyMark : null}{branchShown ? <Meta text={workspace.branch ?? ""} shared={rowShared} /> : null}{shows.branch && info && (info.ahead || info.behind) ? <AheadBehind ahead={info.ahead ?? 0} behind={info.behind ?? 0} shared={rowShared} /> : null}</View>);
  // The project tag's icon and text take the project's chosen colour, or its automatic one.
  const projectColor = shared.groups.doc.decorations.projects[workspace.projectKey]?.color ?? tileColor(workspace.project);
  if (shows.project && !underOwnProject(config, workspace.pinned)) details.push(<Meta key="project" icon="Folder" color={projectColor} text={workspace.project} shared={rowShared} />);
  if (shows.host && host && shared.hosts.length > 1) details.push(<Meta key="host" icon="Server" text={host} shared={rowShared} />);
  if (shows.diff && changes) details.push(<DiffText key="diff" diff={changes} shared={rowShared} />);
  if (shows.services && info?.services.length) details.push(<ServicesMeta key="services" services={info.services} shared={rowShared} />);
  if (shows.labels && workspace.labels.length) details.push(<LabelsMeta key="labels" labels={workspace.labels} shared={rowShared} />);
  const fallback = twoLine && !line && details.length === 0 ? (workspace.branch ? workspace.branch : !underOwnProject(config, workspace.pinned) ? workspace.project : null) : null;
  const lineText = line ? (
    <Text key="message" style={[styles.meta, !workspaceText && line.tone !== "muted" ? { color: line.tone === "danger" ? c.statusDanger : c.statusWarning } : null]} numberOfLines={1}>
      {line.text}
    </Text>
  ) : null;
  const lead = line ? (
    line.tone === "muted" ? lineText : <Unmuted key="message">{lineText}</Unmuted>
  ) : fallback ? (
    <View key="fallback" style={{ flexDirection: "row", alignItems: "center", gap: GIT_GAP, minWidth: 0 }}>{workspace.branch ? dirtyMark : null}<Meta icon={workspace.branch ? "GitBranch" : "Folder"} text={fallback} shared={rowShared} /></View>
  ) : null;
  // Pinned rows in their own Pinned section need no icon; elsewhere the icon shows it.
  const pinIcon = workspace.pinned && config.groupBy === "none" ? <Icon name="Pin" size={11} color={c.foregroundMuted} /> : null;
  const titleText = (
    <Text style={[styles.label, indicator === "attention" ? { fontWeight: "600" } : null, !workspaceText && workspaceDecor.color ? { color: workspaceDecor.color } : null]} numberOfLines={1}>
      {workspace.title}
    </Text>
  );
  const checkoutMark = workspace.mainCheckout ? <MainCheckoutMark testID={`workspace-main-checkout-${reference.key}`} shared={shared} /> : null;
  const contributors = statusGroups.find(group => group.key === statusDot(indicator)?.dot)?.items ?? [];
  const hideStatusMark = !applies && chatsShown && statusShownOnActiveRow(contributors, listedChatKeys(reference.key, listedTree, shared.listing), props.active.agent?.key ?? null);
  const stateMark = selecting ? (
    <View style={[styles.slot, { height: 20 }]}>
      <Icon name={picked ? "SquareCheck" : "Square"} size={14} color={picked ? c.accent : c.foregroundMuted} />
    </View>
  ) : (
    <MutedMark status><SourceTile source={source} status={hideStatusMark ? null : { indicator, reason: applies ? "User-marked workspace state" : reason, enteredAt: applies || visiting ? null : workspace.since, now: +shared.now }} colors={c} /></MutedMark>
  );
  const runtimeTotal = shared.runtime.status === "ready" && shared.runtime.hostId === reference.hostId ? shared.runtime.workspaces.get(reference.id)?.total : 0;
  const runtime = <RuntimeStrip value={shared.runtime} hostId={reference.hostId} workspaceId={reference.id} t={workspaceText ? { ...t, text: { ...t.text, meta: { ...t.text.meta, color: workspaceText } } } : t} />;
  // The source tile, then on a two-line row the workspace's providers below it: one small icon per provider its chats use,
  // overlapping, most recent first.
  const mark0 = <View style={{ alignItems: "center", width: TILE_SIZE, gap: 3 }}>{stateMark}{twoLine && providers.length && !selecting ? <MutedMark><ProviderStack providers={providers} hostId={reference.hostId} colors={c} testID={`workspace-providers-${reference.key}`} /></MutedMark> : null}</View>;
  // The open workspace lists its chats, and each chat row carries its own mark; the workspace row marks drafts only while it is
  // not the open one, so a draft is never marked twice.
  const draftMark = isOpen || visiting ? null : <WorkspaceDraftMark agents={agents} workspaceKey={reference.key} color={c.foregroundMuted} />;
  // A two-line row: the tile column beside the title and message, then the details line across the whole row below them.
  const main = twoLine ? (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, minWidth: 0 }}>
      {mark0}
      <View style={styles.lines}>
        <View style={[styles.line, { gap: 8 }]}>
          <View testID={`workspace-title-content-${reference.key}`} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
          {titleText}
          {checkoutMark}
            {indicator === "attention" && !hideStatusMark ? <Text accessibilityLabel="New unread result" style={[styles.newBadge, { fontWeight: "600" }]}>New</Text> : null}
          {draftMark}
          {pinIcon}
          </View>
          <ReminderMark reminder={reminder} now={now} shared={shared} />
          {elapsed ? <Text testID={`workspace-age-${reference.key}`} style={[styles.time, { marginLeft: 0, flexShrink: 0 }]}>{elapsed}</Text> : null}
        </View>
        {lead || runtimeTotal ? <View style={[styles.subLine, { gap: 8 }]}><View testID={`workspace-preview-content-${reference.key}`} style={{ flex: 1, minWidth: 0 }}>{lead}</View><View style={{ flexShrink: 0 }}>{runtime}</View></View> : null}
      </View>
      </View>
      {/* The details line runs under the provider icons too, from the row's left edge: the space beside them stays free. */}
      {details.length ? <View testID={`workspace-metadata-${reference.key}`} style={{ minWidth: 0, marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4 }}>{details.map((detail, index) => <View key={index} style={{ maxWidth: "100%", minWidth: 0, flexShrink: 1, minHeight: GIT_LINE, justifyContent: "center" }}>{detail}</View>)}</View> : null}
    </View>
  ) : (
    <>
      {mark0}
      {titleText}
      {checkoutMark}
        {indicator === "attention" && !hideStatusMark ? <Text accessibilityLabel="New unread result" style={[styles.newBadge, { fontWeight: "600" }]}>New</Text> : null}
      {pr ? <PullRequestBadge pr={pr} checks={shows.checks} shared={rowShared} /> : null}
      {details}
      {draftMark}
      {pinIcon}
    </>
  );
  // A row's label replaces the names of everything inside it, so it also says what the row shows beyond its status.
  const spoken = [
    workspace.mainCheckout ? MAIN_CHECKOUT_LABEL : null,
    shows.branch && workspace.branch ? `branch ${workspace.branch}` : null,
    shows.branch && info?.ahead ? `${info.ahead} commits to push` : null,
    shows.branch && info?.behind ? `${info.behind} commits to pull` : null,
    shows.labels && workspace.labels.length ? `labels ${workspace.labels.join(", ")}` : null,
    shows.services && info?.services.length ? `services ${info.services.map((service) => `${service.name} ${service.running ? "running" : "stopped"}`).join(", ")}` : null,
    line?.text,
    runtimeTotal ? runtimeWindow(runtimeTotal) : null,
    pr ? `pull request${pr.number ? ` ${pr.number}` : ""} ${pr.state}${shows.checks && pr.checks !== "none" ? `, ${CHECKS_TEXT[pr.checks]}` : ""}` : null,
    reminder ? `reminder ${formatDue(reminder, now)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <View style={chatsShown ? { paddingBottom: CHAT_CARD_INSET } : undefined}>
      {chatsShown ? <View testID="morphise-chat-card" pointerEvents="none" style={styles.chatCard} /> : null}
      {renameField ?? (
        <RowShell
          rowRef={rowRef}
          twoLine={twoLine}
          actionRows={twoLine ? 2 : 1}
          selected={selecting ? picked : selected}
          checked={selecting ? picked : undefined}
          label={selecting ? `Select ${workspace.title}` : `Open workspace ${workspace.title}, ${STATUS_TITLES[indicator]}${spoken ? `, ${spoken}` : ""}`}
          onPress={() => (selecting ? toggleSelected(reference.key) : pressOpens ? props.navigation.openAgent(pressOpens) : props.navigation.openWorkspace(reference))}
          onLongPress={() => (selecting ? toggleSelected(reference.key) : setMenu("actions"))}
          onHover={hover}
          dim={muting && !active}
          showActions={confirmArchive || menu !== null}
          main={main}
          trailing={null}
          actions={selecting ? undefined : (
            <View testID={`workspace-actions-${reference.key}`} style={{ flexDirection: "row" }}>
              <IconButton t={t} size="sm" icon="Ellipsis" label={`Actions for ${workspace.name}`} onPress={() => setMenu(menu ? null : "actions")} />
            </View>
          )}
          shared={rowShared}
        />
      )}
      <Dropdown t={t} open={(detailsOpen || card) && menu === null && renaming === null} onClose={() => { setCard(false); setDetailsOpen(false); }} anchor={rowRef} passive={!detailsOpen} width={360} maxHeight={detailsOpen ? 520 : 360} header={<View testID="workspace-details-header" style={{ padding: 10, gap: 6, borderBottomWidth: 1, borderColor: c.border }}><View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}><Text selectable style={[t.text.heading, { flex: 1 }]}>{workspace.title}</Text>{detailsOpen ? <><IconButton t={t} size="sm" icon="X" label="Close workspace details" onPress={() => { setDetailsOpen(false); setCard(false); }} /></> : null}</View><Text style={t.text.meta}>Current state: {STATUS_TITLES[indicator]}</Text></View>}>
        {!detailsOpen ? <View testID="workspace-hover-summary" style={{ padding: 10, gap: 6 }}>
          {reminder ? <Text testID="workspace-hover-reminder" style={t.text.meta} numberOfLines={1}>Reminder: {reminderWhen(reminder, now)}</Text> : null}
          {timestamp ? <Text style={t.text.meta}>{timestamp.label}: {timestamp.elapsed === "now" ? "just now" : `${timestamp.elapsed} ago`}</Text> : null}
          <RuntimeStrip value={shared.runtime} hostId={reference.hostId} workspaceId={reference.id} t={t} presentation="summary" />
          <HoverFacts workspace={workspace} info={info} chats={rootAgents.length} subAgents={childAgents.length} running={running.length} now={now} shared={shared} />
        </View> : <>
        <View style={{ padding: 10, gap: 6 }}>
          {timestamp ? <><DetailFact t={t} label={timestamp.label} value={timestamp.elapsed === "now" ? "just now" : `${timestamp.elapsed} ago`} /><DetailFact t={t} label="At" value={new Date(timestamp.at).toLocaleString()} /></> : <Text style={t.text.meta}>Activity timestamp unavailable</Text>}
          {meaning ? <Text style={t.text.meta}>{meaning.text}</Text> : null}
        </View>
        <View style={{ padding: 8, gap: 8, borderTopWidth: 1, borderColor: c.border }}><Text style={t.text.heading}>Agent activity · last 24 hours</Text><RuntimeDetails value={shared.runtime} hostId={reference.hostId} workspaceId={reference.id} t={t} interactive={detailsOpen} /></View>
        {detailsOpen ? <WorkspaceUsage agents={agents} rootCount={rootAgents.length} subCount={childAgents.length} runningCount={running.length} projectCount={projectWorkspaces.length} latest={tree.top[0] ?? null} hostId={shared.taskHost} t={t} /> : null}
        <View style={{ borderTopWidth: 1, borderColor: c.border }}>
        <WorkspaceCard title={workspace.title} workspace={workspace} info={info} host={host} shared={shared} />
        </View>
        </>}
      </Dropdown>
      <Dropdown t={t} open={menu !== null} onClose={closeMenu} anchor={rowRef} width={menu === "colour" ? 300 : 280}>
        {menu === "blocked" ? (
          <View style={{ padding: 8, gap: 8 }}>
            <Text style={[t.text.body, { fontWeight: "600" }]}>Paseo kept {workspace.name} open</Text>
            {blockedReasons.map((reason) => (
              <Text key={reason} style={t.text.small}>{reason}</Text>
            ))}
            <Text style={t.text.small}>Archive anyway loses what is listed above.</Text>
            <MenuItem t={t} icon="Archive" tone={t.c.statusDanger} label="Archive anyway" spokenLabel={`Archive ${workspace.name} anyway`} onPress={archiveAnyway} />
            <MenuItem t={t} icon="X" label="Cancel" onPress={closeMenu} />
          </View>
        ) : menu === "colour" ? (
          <>
            <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Set colour" onPress={() => setMenu("actions")} />
            <DecorPicker t={t} value={workspaceDecor} withIcon={false} onApplyColor={(color) => shared.groups.apply((doc) => setDecoration(doc, "workspaces", reference.key, { icon: doc.decorations.workspaces[reference.key]?.icon ?? null, color }))} onChange={(next) => shared.groups.change((doc) => setDecoration(doc, "workspaces", reference.key, next))} />
          </>
        ) : menu === "labels" ? (
          <>
            <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Labels" onPress={() => setMenu("actions")} />
            {[...new Set([...shared.labels, ...workspace.labels])].sort().map((label) => (
              <MenuItem key={label} t={t} role="checkbox" icon="Tag" label={label} checked={workspace.labels.includes(label)} onPress={() => setLabel(label, !workspace.labels.includes(label))} />
            ))}
            <View style={{ padding: 4 }}>
              <Field t={t} plain icon="Plus" value={newLabel} onChangeText={setNewLabel} onSubmit={createLabel} placeholder="Create label" accessibilityLabel={`Create a label for ${workspace.name}`} />
            </View>
          </>
        ) : (
          <>
            <MenuItem t={t} icon="Info" label="Workspace details" onPress={() => { closeMenu(); setDetailsOpen(true); }} />
            <View style={{ borderTopWidth: 1, borderTopColor: c.border, marginVertical: 4 }} />
            <MenuItem t={t} icon="Copy" label="Copy path" onPress={() => copy(workspace.directory, "path")} />
            {workspace.branch ? <MenuItem t={t} icon="GitBranch" label="Copy branch name" onPress={() => copy(workspace.branch ?? "", "branch name")} /> : null}
            <View style={{ borderTopWidth: 1, borderTopColor: c.border, marginVertical: 4 }} />
            <MenuItem t={t} icon="Pencil" label="Rename workspace" onPress={startRename} />
            <MenuItem t={t} icon="Palette" label="Set colour" hint={workspaceDecor.color ? "Set" : undefined} onPress={() => setMenu("colour")} />
            {/* Pin and Archive are buttons on the row; Pin is here only when its row button is turned off. */}
            {twoLine ? <MenuItem t={t} icon={workspace.pinned ? "PinOff" : "Pin"} label={workspace.pinned ? "Unpin" : "Pin to top"} onPress={togglePin} /> : null}
            <MenuItem t={t} icon="Tag" label="Labels" hint={workspace.labels.length ? String(workspace.labels.length) : undefined} onPress={() => setMenu("labels")} />
            <View style={{ borderTopWidth: 1, borderTopColor: c.border, marginVertical: 4 }} />
            <MenuItem
              t={t}
              icon="AlarmClock"
              label={ownReminder ? "Change reminder" : "Remind me"}
              hint={!linked ? unlinkedHint(shared) : ownReminder ? formatDue(ownReminder, now) : undefined}
              disabled={!linked}
              onPress={() => {
                closeMenu();
                setReminding(true);
              }}
            />
            {/* Only marks that change something: no "Mark as done" on a done workspace. Paseo's own
                unread state cannot be cleared by a plugin, so a natively unread row offers neither. */}
            {markedDone ? <MenuItem t={t} icon="RotateCcw" label="Mark as not done" onPress={() => setMark(null)} /> : markable && indicator !== "done" ? <MenuItem t={t} icon="CircleCheck" label="Mark as done" onPress={() => setMark("done")} /> : null}
            {markedUnread ? <MenuItem t={t} icon="MailOpen" label="Mark as read" onPress={() => setMark(null)} /> : markable && indicator !== "attention" ? <MenuItem t={t} icon="Mail" label="Mark as unread" onPress={() => setMark("unread")} /> : null}
            {/* A workspace belongs to one task, so one that has it says so instead. */}
            <MenuItem t={t} icon="ListPlus" label="Add task" hint={!linked ? unlinkedHint(shared) : ownTask ? "Has a task" : undefined} disabled={!linked || ownTask !== null} onPress={addTask} />
            <MenuItem
              t={t}
              icon="ListChecks"
              label="Select"
              hint="For bulk actions"
              onPress={() => {
                closeMenu();
                viewUi.set({ ...viewUi.get(), selecting: true, selected: [reference.key] });
              }}
            />
            {info?.pullRequest || info?.services.some((service) => service.url) ? <View style={{ borderTopWidth: 1, borderTopColor: c.border, marginVertical: 4 }} /> : null}
            {info?.pullRequest ? (
              <MenuItem
                t={t}
                icon={PR_ICON[info.pullRequest.state]}
                label={`Open pull request${info.pullRequest.number ? ` #${info.pullRequest.number}` : ""}`}
                onPress={() => {
                  closeMenu();
                  void openLink(info.pullRequest?.url ?? "", { workspaceId: reference.hostId === shared.taskHost ? reference.id : null, title: "Pull request" }).catch(report(toast, "open the pull request"));
                }}
              />
            ) : null}
            {info?.pullRequest ? <MenuItem t={t} icon="Link" label="Copy pull request link" onPress={() => copy(info.pullRequest?.url ?? "", "pull request link")} /> : null}
            {info?.services
              .filter((service) => service.url)
              .map((service) => (
                <MenuItem
                  key={service.name}
                  t={t}
                  icon="ExternalLink"
                  label={`Open ${service.name}`}
                  hint={service.port ? `:${service.port}` : undefined}
                  onPress={() => {
                    closeMenu();
                    void openLink(service.url ?? "", { workspaceId: reference.hostId === shared.taskHost ? reference.id : null, title: service.name }).catch(report(toast, `open ${service.name}`));
                  }}
                />
              ))}
            <View style={{ borderTopWidth: 1, borderTopColor: c.border, marginVertical: 4 }} />
            <MenuItem t={t} icon="Archive" label={confirmArchive ? archiveConfirm(workspace.name, found).label : "Archive workspace"} spokenLabel={confirmArchive ? archiveConfirm(workspace.name, found).accessibilityLabel : `Archive ${workspace.name}`} tone={t.c.statusDanger} filled={confirmArchive} onPress={archive} />
          </>
        )}
      </Dropdown>
      {reminding ? <InlinePicker target={{ kind: "workspace", workspaceId: reference.id, title: workspace.title }} title={workspace.title} onDone={() => setReminding(false)} shared={shared} /> : null}
      {chatsShown ? <WorkspaceChats workspaceKey={visiting && section ? `${section.id}:${reference.key}` : reference.key} chats={chats} subsOf={listedTree.children} openKey={openChat ?? props.active.agent?.key ?? null} shared={cardShared} /> : null}
    </View>
  );
}

// One chat in the Chats list.
function QuickChatRow({ reference, shared, previewVisible }: { reference: AgentRef; shared: Shared; previewVisible: boolean }) {
  const { props, styles, t, now } = shared;
  const toast = useToast();
  const chat = useAgent(reference, (item) => ({ title: item.title || "Quick Chat", provider: item.provider, model: item.model, indicator: chatIndicator(item), workspace: item.workspace, last: item.lastActivityAt }));
  const preview = useSidebarMessage(previewVisible ? reference : null);
  const openScreen = useValue(screenOpener);
  const row = useRef<View>(null);
  const [menu, setMenu] = useState(false);
  const [hovered, setHovered] = useState(false);
  const focused = useFocusWithin(row);
  const source = useChatSource(chat ? reference : null, { title: chat?.title ?? null, bot: false, ownBranch: false });
  if (!chat) return null;
  const attention = shared.attentionOf(reference.hostId).get(reference.id);
  const indicator = resolvedChatIndicator(chat.indicator, shared.attentionOf(reference.hostId), reference.id, shared.attentionOf.asks(reference.hostId, reference.id));
  const elapsed = sidebarTime(indicator, null, chat.last, now, false);
  const host = shared.hosts.length > 1 ? shared.hosts.find((host) => host.serverId === reference.hostId)?.label ?? reference.hostId : null;
  const label = `Open Quick Chat: ${chat.title}${host ? ` on ${host}` : ""}`;
  const rowShared = { ...shared, styles: { ...styles, row: { ...styles.row, minHeight: 52 }, twoLine: { ...styles.twoLine, paddingVertical: 4 }, lines: { ...styles.lines, gap: 1 }, hovered: { backgroundColor: t.c.surface2 } } };
  const actionsShown = hovered || focused || menu || TOUCH;
  return <View testID={`quick-chat-row-${reference.key}`}>
    <RowShell rowRef={row} selected={props.active.agent?.key === reference.key} dim={styles.muteInactive && props.active.agent?.key !== reference.key} label={label} onPress={() => props.navigation.openAgent(reference)} onLongPress={() => setMenu(true)} twoLine onHover={setHovered} showActions={menu} shared={rowShared}
      main={<><View style={{ width: TILE_SIZE, alignItems: "center", gap: 3 }}><MutedMark status><SourceTile source={source} status={{ indicator, reason: attention?.error || attention?.permission?.title, now: +now }} colors={t.c} /></MutedMark><MutedMark><ProviderStack providers={[chat.provider]} hostId={reference.hostId} colors={t.c} testID={`quick-chat-provider-${reference.key}`} /></MutedMark></View><View style={rowShared.styles.lines}><View style={[styles.line, { gap: 8 }]}><View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}><Text testID={`quick-chat-title-${reference.key}`} style={[styles.label, { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>{chat.title}</Text><DraftMark agent={reference} color={t.c.foregroundMuted} /></View>{elapsed && !actionsShown ? <Text style={styles.time}>{elapsed}</Text> : null}</View><View style={[styles.subLine, { gap: 8 }]}><View style={{ flex: 1, minWidth: 0 }}><Text testID={`quick-chat-preview-${reference.key}`} numberOfLines={1} style={styles.secondary}>{preview?.text || (preview?.status === "failed" ? "Preview unavailable" : preview?.status === "loading" ? "Loading preview…" : "No reply yet")}</Text></View><RuntimeStrip value={shared.runtime} hostId={reference.hostId} workspaceId={chat.workspace.id} t={t} /></View></View></>}
      actions={<IconButton t={t} size="sm" icon="Ellipsis" label={`Actions for Quick Chat ${chat.title}`} onPress={() => setMenu(!menu)} />} />
    <Dropdown t={t} open={menu} onClose={() => setMenu(false)} anchor={row} width={260}>
      <MenuItem t={t} icon="ArrowUpRight" label="Open chat" onPress={() => { setMenu(false); props.navigation.openAgent(reference); }} />
      <MenuItem t={t} icon="Folder" label="Open workspace" onPress={() => { setMenu(false); props.navigation.openWorkspace(chat.workspace); }} />
      <MenuItem t={t} icon="Copy" label="Copy chat title" onPress={() => { setMenu(false); void copyText(chat.title).then(() => toast.show("Chat title copied"), (error: unknown) => toast.error(String(error))); }} />
      {reference.hostId === shared.taskHost && openScreen ? <MenuItem t={t} icon="FolderInput" label="Continue in project" onPress={() => { setMenu(false); openScreen({ screenId: "quick-chat", params: { agentId: reference.id } }); }} /> : null}
    </Dropdown>
  </View>;
}

function ChatRow({ reference, shared }: { reference: AgentRef; shared: Shared }) {
  const { props, styles, config, now } = shared;
  const chat = useAgent(reference, (item) => ({
    name: chatName(item),
    indicator: chatIndicator(item),
    workspaceId: item.workspaceId,
    workspace: item.workspace,
    last: item.lastActivityAt,
  }));
  const workspace = useWorkspace(chat?.workspace ?? "", (item) => item.title ?? item.name);
  const remind = useRemindToggle();
  const attention = shared.attentionOf(reference.hostId);
  if (!chat) return null;
  const indicator = resolvedChatIndicator(chat.indicator, attention, reference.id, shared.attentionOf.asks(reference.hostId, reference.id));
  const selected = props.active.agent?.key === reference.key;
  const elapsed = shared.shows.lastActivity ? sidebarTime(indicator, null, chat.last, now, false) : null;
  const groupedByWorkspace = config.groupBy !== "status" && config.groupBy !== "none";
  return (
    <View>
      <RowShell
        selected={selected}
        dim={styles.muteInactive && !selected}
        label={`Open chat ${chat.name}, ${STATUS_TITLES[indicator]}`}
        onPress={() => props.navigation.openAgent(reference)}
        onLongPress={linksTasks(shared, reference.hostId) ? remind.toggle : undefined}
        showActions={linksTasks(shared, reference.hostId) && shared.chatReminders.has(reference.id)}
        main={
          <>
            <View style={styles.iconColumn}><StatusMark indicator={indicator} shared={shared} reason={attention.get(reference.id)?.error || attention.get(reference.id)?.permission?.title} /></View>
            <Text style={[styles.label, indicator === "attention" ? { fontWeight: "600" } : null]} numberOfLines={1}>
              {chat.name}
            </Text>
            <DraftMark agent={reference} color={props.theme.colors.foregroundMuted} />
            {indicator === "attention" ? <Text style={styles.newBadge}>New</Text> : null}
            {!groupedByWorkspace && workspace ? <Text style={styles.secondary} numberOfLines={1}>{workspace}</Text> : null}
          </>
        }
        trailing={elapsed ? <Text style={styles.time}>{elapsed}</Text> : null}
        actions={TOUCH ? undefined : <RemindButton chat={reference}label={chat.name} onPress={remind.toggle} shared={shared} />}
        shared={shared}
      />
      {remind.open ? <InlinePicker target={{ kind: "chat", agentId: reference.id, workspaceId: chat.workspaceId, title: chat.name }} title={chat.name} onDone={remind.close} shared={shared} /> : null}
    </View>
  );
}

function GroupHeading({ title, count, collapsed, onToggle, shared }: { title: string; count: number; collapsed: boolean; onToggle(): void; shared: Shared }) {
  const { styles, props } = shared;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} ${count === 1 ? "item" : "items"}`}
      onPress={onToggle}
      style={styles.heading}
    >
      <Text style={styles.headingText} numberOfLines={1}>
        {title}
      </Text>
      {count > 0 ? <Text style={styles.count}>{count}</Text> : null}
      <View style={{ flex: 1 }} />
      {/* Open or folded, the chevron says the heading folds its group. */}
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={props.theme.colors.foregroundMuted} />
    </Pressable>
  );
}

// One of the user's groups ("Your groups"): its name, count and fold chevron, and a menu to rename it, move it up
// or down, or delete it (its projects then show under Ungrouped; a group with projects asks to confirm first).
// Ungrouped has no menu.
function UserGroupHeading({ group, index, count, collapsed, onToggle, shared }: { group: NestedGroup<{ key: string }>; index: number; count: number; collapsed: boolean; onToggle(): void; shared: Shared }) {
  const { styles, props, t } = shared;
  const key = useId();
  const hovered = useHovered(shared.hover, key);
  const anchor = useRef<View>(null);
  const focused = useFocusWithin(anchor);
  const [menu, setMenu] = useState<"actions" | "decor" | "delete" | null>(null);
  const id = group.groupId;
  const renamingId = useValue(renamingGroup);
  const renaming = id !== null && renamingId === id;
  const [name, setName] = useState(group.title);
  useEffect(() => {
    if (renaming) setName(group.title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renaming]);
  const saved = shared.groups.doc.groups;
  const projects = saved.find((item) => item.id === id)?.projects.length ?? 0;
  // Ungrouped stays last, so it cannot be dragged.
  const groupDrag = id !== null && !renaming ? shared.drag?.groups ?? null : null;
  const dragHandlers = useCardDragHandlers("", id ?? "", groupDrag);
  const close = () => setMenu(null);
  const decor: Decoration = (id ? shared.groups.doc.decorations.groups[id] : undefined) ?? { color: null, icon: null };
  const finishRename = () => {
    if (renamingGroup.get() !== id) return;
    renamingGroup.set(null);
    if (id && name.trim() && name.trim() !== group.title) shared.groups.change((doc) => renameGroup(doc, id, name));
  };
  const remove = () => {
    if (!id) return;
    if (projects > 0 && menu !== "delete") return setMenu("delete");
    close();
    shared.groups.change((doc) => deleteGroup(doc, id));
  };
  const move = (to: number) => {
    close();
    if (id) shared.groups.change((doc) => moveGroup(doc, id, to));
  };
  return (
    <View ref={anchor} onPointerMove={() => shared.hover.mark(key)} style={[styles.heading, { paddingRight: 8 }]} {...dragHandlers}>
      {renaming ? (
        <View style={{ flex: 1 }}>
          <Field t={t} plain autoFocus value={name} onChangeText={setName} onSubmit={finishRename} onBlur={finishRename} maxLength={60} accessibilityLabel={`Name of the group ${group.title}`} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${group.title}, ${count} ${count === 1 ? "item" : "items"}`}
          accessibilityHint={groupDrag ? "Drag to move the group" : undefined}
          onPress={onToggle}
          onLongPress={groupDrag && TOUCH && id ? () => groupDrag.arm(id) : undefined}
          style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6, minHeight: TOUCH ? 40 : 28 }}
        >
          {decor.icon ? (
            <DecorIcon icon={decor.icon} color={decor.color ?? props.theme.colors.foregroundMuted} size={12} />
          ) : decor.color ? (
            // A colour without an icon shows as a small swatch, since the name keeps the normal text colour.
            <View style={{ width: 8, height: 8, borderRadius: radius.sm, backgroundColor: decor.color }} />
          ) : null}
          <Text style={styles.headingText} numberOfLines={1}>
            {group.title}
          </Text>
          {count > 0 ? <Text style={styles.count}>{count}</Text> : null}
          <View style={{ flex: 1 }} />
          <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={props.theme.colors.foregroundMuted} />
        </Pressable>
      )}
      {id !== null && !renaming && (hovered || focused || TOUCH || menu) ? <IconButton t={t} size="sm" icon="Ellipsis" label={`Actions for the group ${group.title}`} onPress={() => (menu ? close() : setMenu("actions"))} /> : null}
      {id !== null ? (
        <Dropdown t={t} open={menu !== null} onClose={close} anchor={anchor} width={menu === "decor" ? 300 : 260}>
          {menu === "delete" ? (
            <View style={{ padding: 8, gap: 8 }}>
              <Text style={[t.text.body, { fontWeight: "600" }]}>Delete {group.title}?</Text>
              <Text style={t.text.small}>
                Its {projects} {projects === 1 ? "project moves" : "projects move"} to Ungrouped. No project or workspace is removed.
              </Text>
              <MenuItem t={t} icon="Trash2" tone={t.c.statusDanger} label={`Delete ${group.title}`} onPress={remove} />
              <MenuItem t={t} icon="X" label="Cancel" onPress={() => setMenu("actions")} />
            </View>
          ) : menu === "decor" ? (
            <>
              <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Colour and icon" onPress={() => setMenu("actions")} />
              <DecorPicker t={t} value={decor} withIcon onApplyColor={(color) => shared.groups.apply((doc) => setDecoration(doc, "groups", id, { icon: doc.decorations.groups[id]?.icon ?? null, color }))} onChange={(next) => shared.groups.change((doc) => setDecoration(doc, "groups", id, next))} />
            </>
          ) : (
          <>
          <MenuItem
            t={t}
            icon="Pencil"
            label="Rename group"
            onPress={() => {
              close();
              renamingGroup.set(id);
            }}
          />
          {shared.groups.byLastUsed ? null : (
            <>
              <MenuItem t={t} icon="ArrowUp" label="Move up" disabled={index === 0} onPress={() => move(index - 1)} />
              <MenuItem t={t} icon="ArrowDown" label="Move down" disabled={index >= saved.length - 1} onPress={() => move(index + 1)} />
            </>
          )}
          <MenuItem t={t} icon="Palette" label="Colour and icon" onPress={() => setMenu("decor")} />
          <MenuItem t={t} icon="Trash2" tone={t.c.statusDanger} label={projects > 0 ? "Delete group…" : "Delete group"} onPress={remove} />
          </>
          )}
        </Dropdown>
      ) : null}
    </View>
  );
}

// A project group's heading, as in Paseo's own sidebar: a letter tile and the project's name. On
// hover the tile turns into the fold chevron and a plus opens Paseo's New workspace screen for the
// project (what Paseo's openProject navigation shows). The count shows on hover, as a detail.
// "Copy path" for a project: its own component, as the path is read from the project, which exists only here.
function CopyPathItem({ project, onDone, t }: { project: ProjectRef; onDone(): void; t: Tokens }) {
  const rootPath = useProject(project, (item) => item.rootPath);
  const toast = useToast();
  if (!rootPath) return null;
  return (
    <MenuItem
      t={t}
      icon="Copy"
      label="Copy path"
      onPress={() => {
        onDone();
        void copyText(rootPath).then(() => toast.show("Copied the path"), report(toast, "copy the path"));
      }}
    />
  );
}

// Under "Your groups" a project with no workspace is listed too, by `projectRef`, and the heading gets a menu: Move to
// group, New workspace and Copy path.
// A project reference that resolves to nothing, so a heading with no project can still call useProject.
const NO_PROJECT = Object.freeze({ kind: "project", key: "[\"\",\"\"]", hostId: "", id: "" }) as ProjectRef;

function ProjectHeading({ title, first, projectRef = null, count, collapsed, onToggle, shared }: { title: string; first: WorkspaceRef | null; projectRef?: ProjectRef | null; count: number; collapsed: boolean; onToggle(): void; shared: Shared }) {
  const { styles, config, props, t } = shared;
  const project = useWorkspace(first ?? "", (workspace) => workspace.project) ?? projectRef;
  // The project's folder, for the GitHub avatars the icon picker offers.
  const projectRoot = useProject(project ?? NO_PROJECT, (item) => item.rootPath) ?? null;
  const summary = project ? shared.projectSummaries?.get(project.key) : null;
  const key = useId();
  const hovered = useHovered(shared.hover, key);
  const chevron = collapsed || hovered;
  const anchor = useRef<View>(null);
  const focused = useFocusWithin(anchor);
  const [menu, setMenu] = useState<"actions" | "move" | "decor" | "remove" | "members" | "rename" | "relocate" | "editor" | null>(null);
  const toast = useToast();
  const [removing, setRemoving] = useState(false);
  // Why Paseo kept the project when its archive checks stopped the delete; Remove anyway then forces it.
  const [removeBlocked, setRemoveBlocked] = useState<readonly string[] | null>(null);
  // An independent project's repositories, looked up when its menu opens; independent projects live on Morphise's own host.
  const [independent, setIndependent] = useIndependentProject(project?.hostId === shared.taskHost ? project?.id ?? null : null, menu !== null);
  // Rename, Change folder, Open in editor and Reveal run on Morphise's own daemon, so only its projects get them; an independent
  // project's folder and name are Morphise's own, so it gets none of them.
  const onDaemon = project !== null && shared.taskHost !== null && project.hostId === shared.taskHost;
  const changeable = onDaemon && !independent;
  const folderGone = onDaemon && project !== null && shared.missingFolders.has(project.id);
  // Only after the confirm: Paseo deletes the project and its workspaces, and the worktrees it made with their ignored files.
  const remove = () => {
    if (!project || removing) return;
    setRemoving(true);
    const force = removeBlocked !== null;
    void shared.removeProject(project.id, force).then(
      (result) => {
        setRemoving(false);
        if (!result.ok && result.blocked && !force) return void setRemoveBlocked(result.reasons ?? []);
        if (!result.ok) return void toast.error(`Could not remove ${title}: ${result.error}`);
        setRemoveBlocked(null);
        setMenu(null);
        toast.show(`Removed ${title}${result.removedWorkspaceIds.length ? ` and ${result.removedWorkspaceIds.length} workspaces` : ""}`);
        shared.groups.change((doc) => setDecoration(moveProject(doc, project.key, null, 0), "projects", project.key, { color: null, icon: null }));
        shared.projectMenu.refresh();
      },
      (error: unknown) => {
        setRemoving(false);
        report(toast, "remove the project")(error);
      },
    );
  };
  const decor: Decoration = (project ? shared.groups.doc.decorations.projects[project.key] : undefined) ?? { color: null, icon: null };
  const custom = config.groupBy === "custom" && project !== null;
  const projectDrag = custom ? shared.drag?.projects ?? null : null;
  const dragHandlers = useCardDragHandlers("", project?.key ?? "", projectDrag);
  const currentGroup = project ? shared.groups.doc.groups.find((group) => group.projects.includes(project.key))?.id ?? null : null;
  const moveTo = (groupId: string | null) => {
    setMenu(null);
    if (project) shared.groups.change((doc) => moveProject(doc, project.key, groupId, Number.MAX_SAFE_INTEGER));
  };
  // The project's menu, in every grouping: from its ⋯ button, a right-click, or a long press (which instead picks the
  // project up to drag while grouped by your groups on a touch screen). Right-click is passed untyped, as in RowShell.
  const openMenu = project ? () => setMenu("actions") : undefined;
  const contextMenu = openMenu && Platform.OS === "web" ? { onContextMenu: (event: { preventDefault(): void }) => (event.preventDefault(), openMenu()) } : {};
  // Morphise's own letter tile stays for a heading with no project and for a colour the user picked; otherwise Paseo's project icon.
  const letterTile = project && projectFallback({ hasProject: true, customColor: Boolean(decor.color) }) === "paseo" ? <View style={styles.tile}><ProjectIcon project={project} displayName={title} size={16} /></View> : <View style={[styles.tile, { backgroundColor: decor.color ?? tileColor(title) }]}>
    <Text style={[styles.tileText, { color: isDarkSurface(decor.color ?? tileColor(title)) ? "#ffffff" : "#18181b" }]}>{title.trim().charAt(0).toUpperCase() || "?"}</Text>
  </View>;
  const iconSource = projectIconSource({ custom: Boolean(decor.icon), folderIcons: styles.projectIcons, sameHost: project?.hostId === shared.taskHost });
  return (
    <View ref={anchor} onPointerMove={() => shared.hover.mark(key)} style={[styles.project, hovered ? styles.hovered : null]} {...dragHandlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} ${count === 1 ? "workspace" : "workspaces"}`}
        accessibilityHint={projectDrag ? "Drag to move it to another group" : undefined}
        onPress={onToggle}
        onLongPress={projectDrag && TOUCH && project ? () => projectDrag.arm(project.key) : openMenu}
        style={styles.projectMain}
        {...contextMenu}
      >
        <View style={styles.iconColumn}>{chevron ? (
          <View style={styles.tile}>
            <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={13} color={props.theme.colors.foregroundMuted} />
          </View>
        ) : (
          iconSource === "custom" && decor.icon ? (
            <View style={styles.tile}>
              {/* A GitHub avatar is a picture and fills the 16px tile, as folder pictures do; glyphs and emoji stay 14px inside it. */}
              <DecorIcon icon={decor.icon} color={decor.color ?? props.theme.colors.foreground} size={decor.icon.startsWith("github:") ? 16 : 14} />
            </View>
          ) : iconSource === "folder" && project ? (
            <View style={styles.tile}><ProjectFolderIcon project={project} githubAvatar={styles.githubAvatars} fallback={letterTile} /></View>
          ) : letterTile
        )}</View>
        <Text style={styles.projectText} numberOfLines={1}>
          {title}
        </Text>
        {folderGone ? <Text numberOfLines={1} accessibilityLabel={`The folder of ${title} is missing`} style={{ color: t.c.statusWarning, fontSize: scaledFont(props.theme, "sm", 11), flexShrink: 0 }}>Folder missing</Text> : null}
        {count > 0 && (hovered || collapsed || TOUCH) ? <Text style={styles.count}>{count}</Text> : null}
        {summary && (summary.running || summary.asking || summary.unread) ? <Text numberOfLines={1} accessibilityLabel={`${summary.running} running, ${summary.asking} asking, ${summary.unread} unread in this project`} style={{ color: summary.asking ? t.c.statusWarning : t.c.foregroundMuted, fontSize: scaledFont(props.theme, "sm", 11), flexShrink: 1 }}>{[summary.running ? `${summary.running} running` : "", summary.asking ? `${summary.asking} asking` : "", summary.unread ? `${summary.unread} new` : ""].filter(Boolean).join(" · ") || `${summary.total} settled`}</Text> : null}
        <View style={{ flex: 1 }} />
      </Pressable>
      {project && (hovered || focused || TOUCH) ? <IconButton t={t} size="sm" icon="Plus" label={`New workspace in ${title}`} onPress={() => props.navigation.openProject(project)} /> : null}
      {project && (hovered || focused || TOUCH || menu) ? <IconButton t={t} size="sm" icon="Ellipsis" label={`Actions for the project ${title}`} onPress={() => setMenu(menu ? null : "actions")} /> : null}
      {project ? (
        <Dropdown t={t} open={menu !== null} onClose={() => { setRemoveBlocked(null); setMenu(null); }} anchor={anchor} width={menu === "members" ? 420 : menu === "decor" || menu === "relocate" ? 300 : 260}>
          {menu === "rename" && project ? (
            <RenameProjectPage t={t} projectId={project.id} title={title} deps={shared.projectMenu} onBack={() => setMenu("actions")} onDone={() => setMenu(null)} />
          ) : menu === "relocate" && project ? (
            <ChangeFolderPage
              t={t}
              projectId={project.id}
              title={title}
              rootPath={projectRoot}
              missing={folderGone}
              deps={shared.projectMenu}
              onBack={() => setMenu("actions")}
              onRelocated={(moved) => {
                // A folder that was a project already keeps its own group and colour (carryProject fills only empty places).
                if (!moved.existed) shared.groups.change((doc) => carryProject(doc, project.key, JSON.stringify([project.hostId, moved.projectId])));
                setRemoveBlocked(null);
                setMenu("remove");
              }}
            />
          ) : menu === "editor" && projectRoot ? (
            <OpenInEditorPage t={t} rootPath={projectRoot} deps={shared.projectMenu} onBack={() => setMenu("actions")} onDone={() => setMenu(null)} />
          ) : menu === "members" && independent ? (
            <IndependentMembersPage t={t} project={independent} onChange={setIndependent} onBack={() => setMenu("actions")} />
          ) : menu === "remove" && project ? (
            <View style={{ padding: 8, gap: 8 }}>
              <Text style={[t.text.body, { fontWeight: "600" }]}>{removeBlocked ? `Paseo kept ${title}` : `Remove ${title}?`}</Text>
              {removeBlocked ? (
                <>
                  {removeBlocked.length ? removeBlocked.map((reason) => <Text key={reason} style={t.text.small}>{reason}</Text>) : <Text style={t.text.small}>Archiving its workspaces would lose work.</Text>}
                  <Text style={t.text.small}>Remove anyway loses what is listed above.</Text>
                </>
              ) : null}
              <Text style={t.text.small}>
                Paseo deletes the project and archives its workspaces{count ? ` (${count} shown here)` : ""}. Worktrees Paseo made are deleted with their folders, including files git ignores there. The project folder stays on disk. This cannot be undone.
              </Text>
              <MenuItem t={t} icon="Trash2" tone={t.c.statusDanger} label={removing ? "Removing…" : removeBlocked ? "Remove anyway" : `Remove ${title}`} spokenLabel={removeBlocked ? `Remove ${title} anyway` : undefined} disabled={removing} onPress={remove} />
              <MenuItem t={t} icon="X" label="Cancel" onPress={() => { setRemoveBlocked(null); setMenu("actions"); }} />
            </View>
          ) : menu === "decor" && project ? (
            <>
              <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Colour and icon" onPress={() => setMenu("actions")} />
              <DecorPicker t={t} value={decor} withIcon project={project && projectRoot ? { ref: project, rootPath: projectRoot } : null} onApplyColor={(color) => shared.groups.apply((doc) => setDecoration(doc, "projects", project.key, { icon: doc.decorations.projects[project.key]?.icon ?? null, color }))} onChange={(next) => shared.groups.change((doc) => setDecoration(doc, "projects", project.key, next))} />
            </>
          ) : menu === "move" ? (
            <>
              <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Move to group" onPress={() => setMenu("actions")} />
              {shared.groups.doc.groups.map((group) => (
                <MenuItem key={group.id} t={t} role="radio" icon="Folder" label={group.name} checked={group.id === currentGroup} onPress={() => moveTo(group.id)} />
              ))}
              <MenuItem t={t} role="radio" icon="FolderMinus" label="Ungrouped" checked={currentGroup === null} onPress={() => moveTo(null)} />
            </>
          ) : (
            <>
              {/* Groups arrange the list only while it is grouped by your groups. */}
              {changeable && folderGone ? <MenuItem t={t} icon="FolderSync" tone={t.c.statusWarning} label="Change folder…" hint="Folder missing" onPress={() => setMenu("relocate")} /> : null}
              {custom ? <MenuItem t={t} icon="FolderInput" label="Move to group" expanded={false} onPress={() => setMenu("move")} /> : null}
              <MenuItem t={t} icon="Palette" label="Colour and icon" onPress={() => setMenu("decor")} />
              {independent ? <MenuItem t={t} icon="Boxes" label="Repositories" hint={`${independent.members.length}`} expanded={false} onPress={() => setMenu("members")} /> : null}
              <MenuItem
                t={t}
                icon="Plus"
                label="New workspace"
                onPress={() => {
                  setMenu(null);
                  if (project) props.navigation.openProject(project);
                }}
              />
              {project ? <CopyPathItem project={project} onDone={() => setMenu(null)} t={t} /> : null}
              {changeable ? <MenuItem t={t} icon="Pencil" label="Rename…" onPress={() => setMenu("rename")} /> : null}
              {changeable && !folderGone ? <MenuItem t={t} icon="FolderSync" label="Change folder…" onPress={() => setMenu("relocate")} /> : null}
              {onDaemon && !folderGone && projectRoot ? <MenuItem t={t} icon="Code" label="Open in editor" expanded={false} onPress={() => setMenu("editor")} /> : null}
              {onDaemon && !folderGone && projectRoot ? (
                <MenuItem
                  t={t}
                  icon="FolderOpen"
                  label={isMac() ? "Reveal in Finder" : "Show in folder"}
                  onPress={() => {
                    setMenu(null);
                    void shared.projectMenu.reveal(projectRoot).then((result) => { if (!result.ok) toast.error(`Could not show ${title}: ${result.reason}`); }, report(toast, "show the folder"));
                  }}
                />
              ) : null}
              <MenuItem t={t} icon="Trash2" tone={t.c.statusDanger} label="Remove project…" onPress={() => { setRemoveBlocked(null); setMenu("remove"); }} />
            </>
          )}
        </Dropdown>
      ) : null}
    </View>
  );
}

type Menu = "filter" | "view" | null;

interface HeaderProps {
  menu: Menu;
  setMenu(menu: Menu): void;
  focus: ReactNode;
  filters: number;
  // Where the Filter and Display menus open from.
  headerRef: RefObject<View | null>;
  shared: Shared;
}

// Keep list navigation separate from global rail actions; secondary list actions share one menu.
// Menus open over the list instead of pushing it down.
function Header({ menu, setMenu, focus, filters, onNext, headerRef, shared }: HeaderProps & { onNext: (() => void) | null }) {
  const filled = usePrefs().sidebarToolbarFill === "filled";
  const { styles, props, t } = shared;
  const toggle = (next: Exclude<Menu, null>) => setMenu(menu === next ? null : next);
  const openScreen = useValue(screenOpener);
  return (
    <View ref={headerRef} style={styles.header}>
      {focus}
      {openScreen ? <IconButton outlined filled={filled} t={t} size="md" icon={DISPATCH_ICON} label="Dispatch: start several agents in new workspaces" onPress={() => openScreen({ screenId: DISPATCH_SCREEN_ID })} /> : null}
      <IconButton outlined filled={filled} t={t} size="md" icon="SkipForward" label={onNext ? "Open the next one that needs you" : "Nothing needs you"} disabled={onNext === null} onPress={() => onNext?.()} />
      <IconButton outlined filled={filled} t={t} size="md" icon="Ellipsis" selected={menu !== null} tone={menu !== null || filters ? props.theme.colors.foreground : undefined} label={`Settings: grouping, sorting and filters${filters ? `, ${filters} filters on` : ""}`} onPress={() => toggle("view")} />
    </View>
  );
}

// A titled block inside a menu.
function MenuSection({ title, children, shared }: { title: string; children: ReactNode; shared: Shared }) {
  return (
    <View style={{ paddingVertical: 4 }}>
      <Text style={[shared.styles.headingText, { paddingHorizontal: 8, paddingBottom: 2 }]}>{title}</Text>
      {children}
    </View>
  );
}

interface FilterMenuProps {
  state: ViewState;
  save(next: Partial<ViewState>): void;
  projects: readonly { key: string; title: string }[];
  shared: Shared;
}

// Non-status toggles remain independent of the focus tabs.
const TOGGLE_LABELS = { changedOnly: "With changed lines", pinnedOnly: "Pinned" } as const;

// Projects and non-status toggles remain alongside the separate focus tabs.
function FilterMenu({ state, save, projects, shared }: FilterMenuProps) {
  const { t, config } = shared;
  const toggleProject = (key: string) => save({ projectFilter: state.projectFilter.includes(key) ? state.projectFilter.filter((item) => item !== key) : [...state.projectFilter, key] });
  return (
    <>
      <MenuSection title="Filter" shared={shared}>
        {config.list === "workspaces" ? (
          <>
            <MenuItem t={t} role="checkbox" icon="FileDiff" label={TOGGLE_LABELS.changedOnly} checked={state.changedOnly} onPress={() => save({ changedOnly: !state.changedOnly })} />
            <MenuItem t={t} role="checkbox" icon="Pin" label={TOGGLE_LABELS.pinnedOnly} checked={state.pinnedOnly} onPress={() => save({ pinnedOnly: !state.pinnedOnly })} />
          </>
        ) : null}
      </MenuSection>
      {config.list === "workspaces" && projects.length > 1 ? (
        <MenuSection title="Projects" shared={shared}>
          {projects.map((project) => (
            <MenuItem key={project.key} t={t} role="checkbox" dot={tileColor(project.title)} label={project.title} checked={state.projectFilter.includes(project.key)} onPress={() => toggleProject(project.key)} />
          ))}
        </MenuSection>
      ) : null}
      <View style={{ borderTopWidth: 1, borderTopColor: t.c.border, paddingTop: 4 }}>
        <MenuItem t={t} icon="X" label="Clear filters" disabled={!(focusStatuses(state).length || state.projectFilter.length || state.changedOnly || state.pinnedOnly)} onPress={() => save({ ...toggleFocus(state, "all"), statusFilter: [], projectFilter: [], hideDone: false, changedOnly: false, pinnedOnly: false })} />
      </View>
    </>
  );
}

// The Display menu's way to every other sidebar setting, above its list so it stays in sight however long the list.
function ViewMenuHeader({ t, openSettings }: { t: Tokens; openSettings(): void }) {
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.c.border, paddingBottom: 4 }}>
      <MenuItem t={t} icon="Settings2" label="All sidebar settings" onPress={openSettings} />
    </View>
  );
}

// The Display menu: how the list is grouped and sorted, in the same one-line rows as the Filter menu. Everything else
// (rows, row height, chats under workspaces, text size, spacing, indent, branch lines, what rows show) lives in
// Settings, Sidebar, one press away: that row is pinned above the list (`ViewMenuHeader`), so it never scrolls out of
// sight. Group and sort are saved to the active layout so every app shows the same list.
function ViewMenu({ update, shared }: { update(patch: Partial<ViewConfig>): void; shared: Shared }) {
  const { t, config } = shared;
  // Choosing the current value writes nothing, so an unchanged option never adds a key an older version cannot read.
  const choices = <Value extends string>(title: string, current: Value, options: readonly (readonly [Value, string])[], apply: (value: Value) => void) => (
    <MenuSection title={title} shared={shared}>
      {options.map(([value, label]) => (
        <MenuItem key={value} t={t} role="radio" label={label} checked={value === current} onPress={() => value !== current && apply(value)} />
      ))}
    </MenuSection>
  );
  return (
    <>
      {config.groupBy === "custom" ? <MenuItem t={t} icon="FolderPlus" label="New group" onPress={() => { const id = newGroupId(); renamingGroup.set(id); shared.groups.change((doc) => createGroup(doc, id)); }} /> : null}
      {choices("Group by", config.groupBy, [["project", "Project"], ["custom", "Your groups"], ["status", "Status"], ["activity", "Last used"], ["label", "Label"], ["none", "None"]] as const, (groupBy) => update({ groupBy }))}
      {choices("Sort by", config.orderBy, [["activity", "Last prompt"], ["created", "Created"], ["status", "Status"], ["name", "Name"], ["statusChanged", "Status change"], ["changes", "Changed lines"]] as const, (orderBy) => update({ orderBy }))}
    </>
  );
}

export interface ViewDeps extends PickerDeps {
  // Saves the view's group, sort and limit options to the active layout.
  updateView(patch: Partial<ViewConfig>): Promise<void>;
  // Changes the user's project groups ("Your groups").
  changeGroups(operation: (doc: ProjectGroups) => ProjectGroups): Promise<void>;
  // Removes a project and its workspaces (Paseo's CLI on the daemon).
  removeProject(projectId: string, force?: boolean): Promise<RemoveProjectResult>;
  // Rename, Change folder, Open in editor and Reveal for a project, and which projects' folders are gone.
  projectMenu: ProjectMenuDeps;
  // Opens Settings, Sidebar on the layout in use (the Display menu's "All sidebar settings").
  openSidebarSettings(): void;
  // Opens Workbench, Tasks with this task's editor.
  openTask(taskId: string): void;
  // The id of the host whose task document this app edits; null until known.
  taskHost: ValueStore<string | null>;
  // What each chat of that host asks of the person or has ready for them.
  chatLines: ValueStore<ChatLines>;
  // False until the first workspace list arrives, while the view shows loading placeholders.
  workspacesReady: ValueStore<boolean>;
}

interface RowSource {
  sections: { key: string; title: string | null; items: readonly { key: string }[] }[];
  // Rows the row limit never hides.
  protectedKeys: ReadonlySet<string>;
  // Opens the next row that needs the user, in view order; null when none does.
  onNext: (() => void) | null;
  noun: string;
  renderRow(reference: { key: string }, shared: Shared): ReactNode;
  // "Your groups": the sections placed under the user's groups (`sections` then lists them flat, in that order, for
  // Next and bulk actions); null for every other grouping.
  nested: NestedGroup<{ key: string }>[] | null;
  // Every project by key, so a project with no workspace still has a heading under "Your groups".
  projectRefs: ReadonlyMap<string, ProjectRef>;
  // The section each chat and sub-agent belongs in, and the workspaces a Status section lists only for some of theirs.
  nestedIn?: ReadonlyMap<string, StatusSection>;
  split?: ReadonlySet<string>;
  // The Status section header's summary (statusSectionDetail); null outside a Status section or when there is nothing to say.
  detail(now: Date): string | null;
}

// True when anything narrows the list; projects with no workspace then stay out of "Your groups".
const filtering = (filter: Filter) => filter.statuses.length > 0 || filter.search !== "" || (filter.projects?.length ?? 0) > 0 || !!filter.hideDone || !!filter.changedOnly || !!filter.pinnedOnly;

type Where<Snapshot> = (item: Snapshot) => boolean;

// Next visits what needs the user in the order the view shows it, then anything a filter hides,
// so a filter never makes Next say "Nothing needs you" while something does.
function withHidden<Ref extends { key: string }>(shown: readonly Ref[], all: readonly Ref[]): Ref[] {
  const keys = new Set(shown.map((ref) => ref.key));
  return [...shown, ...all.filter((ref) => !keys.has(ref.key))];
}

// What waits on the user: each host's chats with a pending permission request, the chats that ended their turn on a
// question, and the workspaces holding one of those.
type Waiting = ((hostId: string) => AttentionList) & { asks(hostId: string, agentId: string): boolean; asksIn(workspaceKey: string): boolean };

function useWaiting(attentionOf: (hostId: string) => AttentionList, lines: ValueStore<ChatLines>, taskHost: string | null): Waiting {
  const all = useValue(lines);
  const asking = useMemo(() => new Set([...all.values()].filter((line) => line.kind === "question").map((line) => line.agentId)), [all]);
  const idle = (agent: PluginAgentSnapshot) => asking.has(agent.id) && askingIndicator(chatIndicator(agent), true) === "needs_input";
  const keys = useAgents({ where: (agent) => agent.hostId === taskHost && !agent.background && idle(agent), groupBy: (agent) => ({ key: agent.workspace.key }) }).map((group) => group.key).join("\n");
  return useMemo(() => {
    const workspaces = new Set(keys ? keys.split("\n") : []);
    return Object.assign((hostId: string) => attentionOf(hostId), { asks: (hostId: string, agentId: string) => hostId === taskHost && asking.has(agentId), asksIn: (key: string) => workspaces.has(key) });
  }, [attentionOf, asking, keys, taskHost]);
}

// A chat's snapshot with what Paseo's snapshot leaves out: a pending permission request, or a turn that ended on a question.
function permissionSnapshot(chat: PluginAgentSnapshot, attentionOf: Shared["attentionOf"]): PluginAgentSnapshot {
  const waits = resolvedChatIndicator(chatIndicator(chat), attentionOf(chat.hostId), chat.id, attentionOf.asks(chat.hostId, chat.id)) === "needs_input";
  return waits ? { ...chat, attentionReason: "permission", requiresAttention: true } : chat;
}

// The group key for top-level agents when agents are grouped by parent; agent ids are UUIDs, so it
// cannot clash with a parent id.
const TOP_LEVEL = "~top-level";

function parentsOf(groups: readonly { key: string; items: readonly { id: string }[] }[]): Map<string, string | null> {
  const parents = new Map<string, string | null>();
  for (const group of groups) for (const item of group.items) parents.set(item.id, group.key === TOP_LEVEL ? null : group.key);
  return parents;
}

// Morphise's Done and Unread marks change what a workspace's status is for every rule: filters,
// sorting, status groups, the row limit and Next all see the marked status.
// A workspace not loaded yet shows no mark, as before its host's first snapshot.
// The workspace as the sidebar sorts and groups it: its Morphise mark applied to its state, and its last activity (the
// time its row shows) beside Paseo's last prompt, so ordering by activity follows that time.
function withMark(workspace: PluginWorkspaceSnapshot, infoOf: Shared["infoOf"], waiting?: Waiting): PluginWorkspaceSnapshot & { lastActivityAt: string | null } {
  const info = infoOf(workspace.ref);
  const known = info && info !== "loading" ? info : null;
  const mark = known ? known.mark : null;
  // A Done or Unread mark is the user's own word on the workspace, so it wins over a question still open in it.
  const indicator = markApplies(workspace.indicator, workspace.statusEnteredAt, mark) ? effectiveIndicator(workspace.indicator, workspace.statusEnteredAt, mark) : askingIndicator(workspace.indicator, waiting?.asksIn(workspace.ref.key) ?? false);
  return { ...workspace, indicator, lastActivityAt: known ? known.lastActive : null };
}

// Project keys, most recently used first (by their most recently used shown workspace), and how to order "Your groups"
// with them: groups by last use while Settings, Sidebar asks for it (the default), else in the saved order; projects
// inside each group by last use only once that setting is read and on (`projects`).
function useRecentProjects(showBackground: boolean, infoOf: Shared["infoOf"]): { keys: readonly string[]; on: boolean; projects: boolean } {
  const order = useSettings(groupOrderSettings);
  const keys = useWorkspaces({ where: (workspace) => isVisible(workspace, showBackground), orderBy: (left, right) => byLastUsed(withMark(left, infoOf), withMark(right, infoOf)), groupBy: (workspace) => ({ key: projectKeyOf(workspace) }) }).map((group) => group.key);
  return { keys, on: order.status !== "ready" || order.values.lastUsedFirst, projects: order.status === "ready" && order.values.projectsLastUsedFirst };
}
function orderUserGroups<Ref>(nested: NestedGroup<Ref>[], recent: { keys: readonly string[]; on: boolean; projects: boolean }): NestedGroup<Ref>[] {
  const inner = recent.projects ? orderProjectsByLastUsed(nested, recent.keys) : nested;
  return recent.on ? orderGroupsByLastUsed(inner, recent.keys) : inner;
}

// The query hooks return refs, not snapshots, so a section's summary groups its rows by state and state time and reads them
// back from the group keys. One group per distinct pair, counted by its size.
const DETAIL_SEPARATOR = "\u0000";
const detailKey = (indicator: Indicator, since: string | null) => `${indicator}${DETAIL_SEPARATOR}${since ?? ""}`;
function detailFrom(scope: StatusSection | undefined, groups: readonly { key: string; items: readonly unknown[] }[], now: Date) {
  if (!scope) return null;
  const items = groups.flatMap((group) => {
    const [indicator, since] = group.key.split(DETAIL_SEPARATOR) as [Indicator, string];
    return group.items.map(() => ({ indicator, since: since || null }));
  });
  return statusSectionDetail(scope, items, now);
}

// The Status section each chat and sub-agent belongs in. The hooks return refs, so what decides it travels in group keys.
function useNestedSections(on: boolean, attentionOf: Shared["attentionOf"]) {
  const groups = useAgents({ where: (agent) => on && !agent.background, groupBy: (agent) => ({ key: JSON.stringify([agent.workspace.key, agent.parentAgentId, chatIndicator(permissionSnapshot(agent, attentionOf)), (agent.backgroundWork?.count ?? 0) > 0]) }) });
  const agents = groups.flatMap((group) => {
    const [workspaceKey, parentId, indicator, background] = JSON.parse(group.key) as [string, string | null, Indicator, boolean];
    return group.items.map((ref): NestedAgent => ({ key: ref.key, id: ref.id, parentId, workspaceKey, indicator, background }));
  });
  return { agents, of: nestedSections(agents) };
}

function workspaceRows(config: ViewConfig) {
  return function useWorkspaceRows(filter: Filter, props: PluginSidebarViewProps, showBackground: boolean, infoOf: Shared["infoOf"], groups: ProjectGroups, attentionOf: Shared["attentionOf"], presentation = config, statusDesign = false, scope?: StatusSection, now = new Date()): RowSource {
  const config = presentation;
  // Like Paseo's own sidebar, pinned workspaces get their own section above the groups.
  const pinnedApart = config.groupBy !== "none" && !statusDesign;
  // "Your groups" groups workspaces by project first, then places the projects under the user's groups.
  const custom = config.groupBy === "custom";
  const keyConfig: ViewConfig = custom ? { ...config, groupBy: "project" } : config;
    const marked = (workspace: PluginWorkspaceSnapshot) => withMark(workspace, infoOf, attentionOf);
    // A workspace is listed in the section of its own state, and in every other section that some of its chats or sub-agents
    // belong in. A Done or Unread mark speaks for the whole workspace, so a marked one stays whole.
    const nestedStates = useNestedSections(!!scope, attentionOf);
    const holding = new Set(nestedStates.agents.filter((agent) => nestedStates.of.get(agent.key) === scope).map((agent) => agent.workspaceKey));
    const home = (workspace: PluginWorkspaceSnapshot) => !scope || statusLayoutKey(marked(workspace).indicator) === `status-layout:${scope}`;
    const isMarked = (workspace: PluginWorkspaceSnapshot) => {
      const info = infoOf(workspace.ref);
      return !!info && info !== "loading" && markApplies(workspace.indicator, workspace.statusEnteredAt, info.mark);
    };
    const splits = (workspace: PluginWorkspaceSnapshot) => !home(workspace) && holding.has(workspace.ref.key) && !isMarked(workspace);
    const shown = (workspace: PluginWorkspaceSnapshot) => isVisible(workspace, showBackground) && (home(workspace) || splits(workspace)) && matchesFilter(marked(workspace), filter);
    const split = new Set(useWorkspaces({ where: (workspace) => shown(workspace) && splits(workspace) }).map((ref) => ref.key));
    const splitChat = (agent: PluginAgentSnapshot) => split.has(agent.workspace.key) && nestedStates.of.get(agent.ref.key) === scope;
    // A workspace active elsewhere contributes only the activity of its finished chats and sub-agents here.
    const splitDetails = useAgents({ where: splitChat, groupBy: (agent) => scope === "completed"
      ? JSON.stringify([agent.workspace.key, agent.lastActivityAt])
      : detailKey(chatIndicator(permissionSnapshot(agent, attentionOf)), null) });
    const finished = new Map<string, string>();
    if (scope === "completed") {
      for (const group of splitDetails) {
        const [key, at] = JSON.parse(group.key) as [string, string | null];
        const previous = finished.get(key);
        if (at && Date.parse(at) <= +now && (!previous || Date.parse(at) > Date.parse(previous))) finished.set(key, at);
      }
    }
    // The same time drives the row, the Completed summary and the first row that places each project.
    const detailGroups = useWorkspaces({
      where: (workspace) => !!scope && shown(workspace) && (scope === "completed" || home(workspace)),
      groupBy: (workspace) => {
        const row = marked(workspace);
        if (scope !== "completed") return detailKey(row.indicator, row.statusEnteredAt);
        const at = split.has(row.ref.key) ? finished.get(row.ref.key)
          : workspaceTimestamp(isMarked(workspace) ? null : row.statusEnteredAt, row.lastActivityAt, row.lastPromptAt, row.createdAt, now)?.at;
        return detailKey("done", at ?? null);
      },
    });
    const times = new Map<string, number>();
    const byCompletion = scope === "completed" && config.orderBy === "activity";
    if (byCompletion) {
      for (const group of detailGroups) {
        const at = group.key.split(DETAIL_SEPARATOR)[1];
        if (at) for (const ref of group.items) times.set(ref.key, Date.parse(at));
      }
    }
    const compareBase = compareWorkspaces<PluginWorkspaceSnapshot>(config, byCompletion
      ? (left, right) => (times.get(right.ref.key) ?? Number.MIN_SAFE_INTEGER) - (times.get(left.ref.key) ?? Number.MIN_SAFE_INTEGER)
      : undefined);
    const compare = (left: PluginWorkspaceSnapshot, right: PluginWorkspaceSnapshot) => compareBase(marked(left), marked(right));
    const pinned = useWorkspaces({ where: (workspace) => shown(workspace) && workspace.pinnedAt !== null, orderBy: compare });
    const inGroups = (workspace: PluginWorkspaceSnapshot) => shown(workspace) && !(pinnedApart && workspace.pinnedAt !== null);
    // The same hook in both branches, so the hook order never depends on the grouping.
    const groupedRefs = useWorkspaces(config.groupBy === "none" ? { where: inGroups, orderBy: compare } : { where: inGroups, orderBy: compare, groupBy: (workspace) => statusDesign ? statusLayoutKey(marked(workspace).indicator) : groupKeys(keyConfig, marked(workspace)) });
    const grouped = config.groupBy === "none" ? [{ key: "all", title: null, items: groupedRefs as readonly WorkspaceRef[] }] : orderGroups<Group<WorkspaceRef>>(groupedRefs as readonly Group<WorkspaceRef>[], keyConfig);
    // Every project, one group each, for their names and refs; called always, so the hook order never changes.
    const allProjects = useProjects({ groupBy: (project) => ({ key: project.ref.key, title: project.displayName }) });
    const projectRefs = new Map(allProjects.flatMap((group) => group.items.map((ref) => [ref.key, ref] as const)));
    const inner = grouped.map((group) => ({ key: group.key, title: group.title ?? "", items: group.items, project: group.key.slice("project:".length) }));
    const listed = new Set(inner.map((section) => section.project));
    // Projects whose unarchived workspaces are all hidden as background; called always, so the hook order never changes.
    const hiddenProjects = new Set(useWorkspaces({ where: (workspace) => workspace.archivingAt === null && !isVisible(workspace, showBackground), groupBy: (workspace) => ({ key: projectKeyOf(workspace) }) }).map((group) => group.key));
    const emptyProjects = custom && !filtering(filter) ? emptyProjectsToList(allProjects, listed, hiddenProjects).map((group) => ({ key: group.key, title: group.title ?? "" })) : [];
    const recentProjects = useRecentProjects(showBackground, infoOf);
    const nested = custom ? orderUserGroups(nestInGroups(inner, groups.groups, emptyProjects), recentProjects) : null;
    const flat = nested ? nested.flatMap((group) => group.sections) : grouped;
    const sections = pinnedApart && pinned.length ? [{ key: "pinned", title: "Pinned", items: pinned }, ...flat] : flat;
    const protectedKeys = new Set(useWorkspaces({ where: (workspace) => shown(workspace) && isProtected(marked(workspace)) }).map((ref) => ref.key));
    const waitingRefs = useWorkspaces({ where: (workspace) => isVisible(workspace, showBackground) && (!scope || statusLayoutKey(marked(workspace).indicator) === `status-layout:${scope}`) && needsAttention(marked(workspace).indicator), orderBy: compare });
    const next = nextAttention(withHidden(attentionOrder(sections, new Set(waitingRefs.map((ref) => ref.key))), waitingRefs), props.active.workspace?.key ?? null);
    // The chats that bring other sections' workspaces here count in the summary too, and Next goes to them last.
    const splitNext = useAgents({ where: (agent) => scope === "awaiting" && splitChat(agent), orderBy: ["lastActivityAt", "desc"] }).find((ref) => ref.key !== props.active.agent?.key);
    return {
      sections,
      protectedKeys,
      onNext: next ? () => props.navigation.openWorkspace(next) : splitNext ? () => props.navigation.openAgent(splitNext) : null,
      noun: "workspaces",
      renderRow: (reference, shared) => <WorkspaceRow key={reference.key} reference={reference as WorkspaceRef} visiting={!!shared.section && split.has(reference.key)} completedActivity={scope === "completed" ? finished.get(reference.key) ?? null : undefined} shared={shared} />,
      nested,
      projectRefs,
      nestedIn: nestedStates.of,
      split,
      detail: (now) => detailFrom(scope, scope === "completed" ? detailGroups : [...detailGroups, ...splitDetails], now),
    };
  };
}

function chatRows(config: ViewConfig) {
  return function useChatRows(filter: Filter, props: PluginSidebarViewProps, showBackground: boolean, infoOf: Shared["infoOf"], groups: ProjectGroups, attentionOf: Shared["attentionOf"], presentation = config, statusDesign = false, scope?: StatusSection): RowSource {
  const config = presentation;
  const compare = compareChats(config);
  const useSections =
    config.groupBy === "none"
      ? (where: Where<PluginAgentSnapshot>) => [{ key: "all", title: null, items: useAgents({ where, orderBy: compare }) }]
      : (where: Where<PluginAgentSnapshot>) =>
          orderGroups<Group<AgentRef>>(useAgents({ where, orderBy: compare, groupBy: (chat) => chatGroupKey(config, chat) }), config);
  const custom = config.groupBy === "custom";
    // Chats in archived, internal or (unless shown) background workspaces stay out, as their
    // workspaces do. A workspace the list has not loaded yet does not hide its chats.
    const inShownWorkspace = (chat: PluginAgentSnapshot) => {
      const workspace = infoOf(chat.workspace);
      return !workspace || workspace === "loading" || workspace.open || (showBackground && workspace.background);
    };
    const listed = (chat: PluginAgentSnapshot) => isSidebarChat(chat) && inShownWorkspace(chat);
    const normalized = (chat: PluginAgentSnapshot) => permissionSnapshot(chat, attentionOf);
    const shown = (chat: PluginAgentSnapshot) => listed(chat) && (!scope || statusLayoutKey(chatIndicator(normalized(chat))) === `status-layout:${scope}`) && chatMatches(normalized(chat), filter);
    const groupedBase = useSections(shown);
    const normalizedStatuses = useAgents({ where: shown, orderBy: compare, groupBy: (chat) => ({ key: statusDesign ? statusLayoutKey(chatIndicator(normalized(chat))) : `status:${chatIndicator(normalized(chat))}`, title: STATUS_TITLES[chatIndicator(normalized(chat))] }) });
    const grouped = config.groupBy === "status" ? orderGroups<Group<AgentRef>>(normalizedStatuses, config) : groupedBase;
    // "Your groups": chats are grouped by workspace, and each workspace goes under its project's group.
    const byProject = useWorkspaces({ groupBy: (workspace) => ({ key: projectKeyOf(workspace), title: projectTitleOf(workspace) }) });
    const projectOf = new Map(byProject.flatMap((group) => group.items.map((ref) => [ref.key, group.key] as const)));
    const recentProjects = useRecentProjects(showBackground, infoOf);
    const nested = custom ? orderUserGroups(nestInGroups(grouped.map((group) => ({ key: group.key, title: group.title ?? "", items: group.items, project: projectOf.get(group.key.slice("workspace:".length)) ?? "" })), groups.groups, []), recentProjects) : null;
    const sections = nested ? nested.flatMap((group) => group.sections) : grouped;
    const isProtectedChat = (chat: PluginAgentSnapshot) => ["needs_input", "failed"].includes(chatIndicator(normalized(chat)));
    const protectedKeys = new Set(useAgents({ where: (chat) => shown(chat) && isProtectedChat(chat) }).map((ref) => ref.key));
    const waitingRefs = useAgents({ where: (chat) => listed(chat) && (!scope || statusLayoutKey(chatIndicator(normalized(chat))) === `status-layout:${scope}`) && needsAttention(chatIndicator(normalized(chat))), orderBy: compare });
    const next = nextAttention(withHidden(attentionOrder(sections, new Set(waitingRefs.map((ref) => ref.key))), waitingRefs), props.active.agent?.key ?? null);
    // Chats have no state-entry time; the last activity stands in for a finish, and a running chat's start is unknown.
    const detailGroups = useAgents({ where: (chat) => !!scope && shown(chat), groupBy: (chat) => detailKey(chatIndicator(normalized(chat)), chatIndicator(normalized(chat)) === "done" ? chat.lastActivityAt : null) });
    return {
      sections,
      protectedKeys,
      onNext: next ? () => props.navigation.openAgent(next) : null,
      noun: "chats",
      renderRow: (reference, shared) => <ChatRow key={reference.key} reference={reference as AgentRef} shared={shared} />,
      nested,
      projectRefs: new Map(),
      detail: (now) => detailFrom(scope, detailGroups, now),
    };
  };
}

// A heading for a group of chats from one workspace, titled with that workspace's name.
// Named from the group's first chat's workspace ref, so the name comes from that chat's host.
function WorkspaceGroupHeading(props: { chat: AgentRef; count: number; collapsed: boolean; onToggle(): void; shared: Shared }) {
  const workspace = useAgent(props.chat, (agent) => agent.workspace);
  const name = useWorkspace(workspace ?? "", (item) => item.title ?? item.name);
  return <GroupHeading title={name ?? "Workspace"} count={props.count} collapsed={props.collapsed} onToggle={props.onToggle} shared={props.shared} />;
}

// Lets "Show in Paseo" open terminals and workspaces: only a mounted view holds the app's references
// to them (client/show.ts). Draws nothing.
function ShowTargets({ navigation }: { navigation: PluginSidebarViewProps["navigation"] }) {
  const latest = useRef<{ terminals: readonly TerminalRef[]; workspaces: readonly WorkspaceRef[]; navigation: PluginSidebarViewProps["navigation"] }>({ terminals: [], workspaces: [], navigation });
  latest.current = { terminals: useTerminals(), workspaces: useWorkspaces(), navigation };
  useEffect(
    () =>
      registerShowNavigator({
        openTerminal(hostId, terminalId) {
          const ref = refOn(latest.current.terminals, hostId, terminalId);
          if (ref) latest.current.navigation.openTerminal(ref);
          return Boolean(ref);
        },
        openWorkspace(hostId, workspaceId) {
          const ref = refOn(latest.current.workspaces, hostId, workspaceId);
          if (ref) latest.current.navigation.openWorkspace(ref);
          return Boolean(ref);
        },
      }),
    [],
  );
  return null;
}

function StatusSectionView({ id, useRows, shared, state, projects, openSettings, drag, renderRows, sticky, cardRef, details }: { id: StatusSection; sticky: number | null; details: boolean; cardRef?: (view: View | null) => void; useRows: ReturnType<typeof workspaceRows>; shared: Shared; state: ViewState; projects: readonly { key: string; title: string }[]; openSettings(): void; drag: DragApi; renderRows(section: RowSource["sections"][number], context: { source: RowSource; shared: Shared; config: ViewConfig; prefix: string }): ReactNode }) {
  const definition = statusSectionSettings[id];
  const stored = useSettings(definition);
  const defaults = definition.schema.parse({}).options;
  const [value, saveOptions, , error] = useDeviceValue(stored, "options", defaults);
  const inheritedGroup = shared.config.groupBy === "status" ? "none" : shared.config.groupBy;
  const config = { ...shared.config, groupBy: value.groupBy ?? inheritedGroup, orderBy: value.orderBy ?? shared.config.orderBy };
  const localState = { ...state, ...value.filters };
  // A section is already one status, so status filters never apply inside it (an earlier saved choice is ignored too).
  const filter: Filter = { statuses: [], search: "", projects: config.list === "workspaces" ? localState.projectFilter : [], changedOnly: config.list === "workspaces" && localState.changedOnly, pinnedOnly: config.list === "workspaces" && localState.pinnedOnly };
  // A new completion can arrive after the last minute tick. Use one current cutoff for the order, rows and summary.
  const now = id === "completed" ? new Date() : shared.now;
  const source = useRows(filter, shared.props, state.showBackground, shared.infoOf, shared.groups.doc, shared.attentionOf, config, false, id, now);
  const [menu, setMenu] = useState(false);
  // The header is the drag handle: the web lifts it after the mouse moves a few pixels, a phone after a long press.
  const dragHandlers = useCardDragHandlers("", id, drag);
  const anchor = useRef<View>(null);
  const t = shared.t;
  // The section already says the status, so project headings inside it drop their whole-project status tally.
  // Under a card, the first project heading's 10px top margin is taken back (the card already separates it; later projects
  // keep theirs, as in Classic). Its own 40px height leaves about 12px of air above its tile, 16px with the card's 4px
  // margin. SECTION_END_GAP gives the same air below the last row, so a section card has equal space above and below it.
  const sectionShared = { ...shared, now, config, statuses: STATUS_SECTION_STATES[id], section: source.nestedIn ? { id, of: source.nestedIn } : undefined, drag: null, projectSummaries: undefined, groups: { ...shared.groups, projectRefs: source.projectRefs } };
  const update = (patch: Partial<typeof value>) => saveOptions({ ...value, ...patch });
  const saveFilters = (patch: Partial<ViewState>) => update({ filters: { focusTab: localState.focusTab, focusSelected: localState.focusSelected, statusFilter: localState.statusFilter, hideDone: localState.hideDone, projectFilter: localState.projectFilter, changedOnly: localState.changedOnly, pinnedOnly: localState.pinnedOnly, ...patch } });
  const count = new Set(source.sections.flatMap((section) => section.items.map((ref) => ref.key))).size;
  // Empty sections fold and sections with items open on their own. A click flips that for the current state only: once
  // the section empties or fills, the flip is dropped and it folds or opens again by itself.
  const fill = count > 0 ? "items" : "empty";
  const flipKey = (state: string) => `status-section-flip:${id}:${state}`;
  const flipped = shared.isExpanded(flipKey(fill));
  const folded = (count === 0) !== flipped;
  const setFolded = (value: boolean) => shared.setExpanded(flipKey(fill), value !== (count === 0));
  const staleFlip = shared.isExpanded(flipKey(fill === "items" ? "empty" : "items"));
  useEffect(() => {
    if (staleFlip) shared.setExpanded(flipKey(fill === "items" ? "empty" : "items"), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill, staleFlip]);
  // A section that opens with a heading (a project, label or pinned group) gets heading-sized air below its last row; a flat
  // list gets a smaller even gap on both sides (the card's own 4px margin counts toward the top).
  const headed = !!source.nested || source.sections[0]?.title != null;
  const firstIsProject = !source.nested && !!source.sections[0]?.key.startsWith("project:");
  const rows = (section: RowSource["sections"][number]) => renderRows(section, { source, shared: sectionShared, config, prefix: `status-section:${id}:` });
  return <View testID={`morphise-status-section-${id}`} style={sticky !== null ? LAYOUT_TRANSPARENT : null}>
    <View ref={cardRef} testID={`morphise-status-sticky-${id}`} style={sticky !== null ? stickyHeader(sticky, t.compact ? 44 : 36, t.c.surface0) : null}><SidebarSectionHeader title={STATUS_SECTION_TITLES[id]} count={count} detail={details ? source.detail(now) : null} collapsed={folded} toggle={() => setFolded(!folded)} anchor={anchor} next={id === "awaiting" ? source.onNext : undefined} menu={() => setMenu(!menu)} menuOpen={menu} drag={dragHandlers} onLongPress={TOUCH ? () => drag.arm(id) : undefined} t={t} /></View>
    {!folded && count > 0 ? <View testID={`morphise-status-body-${id}`} style={headed ? { paddingBottom: SECTION_END_GAP, marginTop: firstIsProject ? -(shared.styles.project.marginTop as number) : 0 } : { paddingTop: FLAT_GAP - 4, paddingBottom: FLAT_GAP }}>{source.nested ? <>{source.sections.filter((section) => section.key === "pinned").map(rows)}{source.nested.map((group, index) => <View key={group.key}><UserGroupHeading group={group} index={index} count={group.sections.reduce((sum, section) => sum + section.items.length, 0)} collapsed={shared.isExpanded(`folded:${id}:${group.key}`)} onToggle={() => shared.setExpanded(`folded:${id}:${group.key}`, !shared.isExpanded(`folded:${id}:${group.key}`))} shared={sectionShared} />{!shared.isExpanded(`folded:${id}:${group.key}`) ? group.sections.map(rows) : null}</View>)}</> : source.sections.map(rows)}</View> : null}
    {!folded && count === 0 ? <Text style={shared.styles.empty}>No {source.noun} match this section's filters</Text> : null}
    {viewUi.get().selecting && config.list === "workspaces" ? <BulkBar shown={new Map(source.sections.flatMap((section) => section.items.filter((ref) => !source.split?.has(ref.key)).map((ref) => [ref.key, ref as WorkspaceRef] as const)))} shared={sectionShared} /> : null}
    {error ? <Text accessibilityRole="alert" style={[t.text.danger, { padding: 8 }]}>{error}</Text> : null}
    <Dropdown t={t} open={menu} onClose={() => setMenu(false)} anchor={anchor} width={420} maxHeight={560} header={<View style={{ padding: 8 }}><Text style={t.text.heading}>{STATUS_SECTION_TITLES[id]} options</Text><Text style={t.text.meta}>Applies only to this section</Text></View>}>
      <ViewMenu update={(patch) => update(patch)} shared={sectionShared} />
      <FilterMenu state={localState} save={saveFilters} projects={projects} shared={sectionShared} />
      <MenuItem t={t} label="Reset section options" icon="RotateCcw" onPress={() => saveOptions(defaults)} />
      <MenuItem t={t} label="All sidebar settings" icon="Settings2" onPress={() => { setMenu(false); openSettings(); }} />
    </Dropdown>
  </View>;
}

export function createSidebarView(config: ViewConfig, deps: ViewDeps) {
  // Chosen once per profile, so each view instance always calls the same hooks.
  const useRows = config.list === "chats" ? chatRows(config) : workspaceRows(config);

  return function MorphiseSidebarView(props: PluginSidebarViewProps) {
    const bottomSettings = useSettings(bottomSectionSettings);
    const quickChatSettings = useSettings(quickChatSidebarSettings);
    const botsVisible = bottomSettings.status === "ready" && bottomSettings.values.botsVisible;
    const quickChatsVisible = quickChatSettings.status === "ready" && quickChatSettings.values.enabled;
    const extraSections = useValue(externalSidebarSections);
    const panelOrder = sidebarPanelOrder(bottomSettings.status === "ready" ? bottomSettings.values.panelOrder : null, [], extraSections).filter((id) => (!props.layout.compact || !WIDE_ONLY_BOTTOM_SECTIONS.includes(id)) && (id !== "quick-chats" || quickChatsVisible));
    const statusDesign = (bottomSettings.status === "ready" ? bottomSettings.values.design : "status") === "status";
    const statusGrouping = statusDesign;
    const showScrollbar = !statusDesign;
    const headerDetails = SIDEBAR_DESIGN.headerDetails;
    const stickyHeaders = STICKY && SIDEBAR_DESIGN.stickyHeaders;
    const statusOrder = bottomSettings.status === "ready" ? bottomSettings.values.statusOrder ?? [...STATUS_SECTIONS] : [...STATUS_SECTIONS];
    const [hasSteps, setHasSteps] = useState(false);
    const [sidebarHeight, setSidebarHeight] = useState(0);
    const t = useTokens(props.theme, TOUCH);
    useEffect(() => installSidebarAccordionLayout(t.c.surface1, props.layout.compact), [t.c.surface1, props.layout.compact]);
    useNavigationHistory(props);
    const reminders = remindersOf(tasksOf(useValue(deps.tasks)));
    // Rows show times, so the clock ticks every minute.
    const now = useReminderClock(reminders.map((entry) => entry.reminder), true);
    const viewState = useSettings(viewStateSettings);
    // The view changes not saved yet, as only the fields changed here. Each tap adds to them and one save runs at a time,
    // merged into the newest stored values, so a quick second tap is neither refused nor lost, and a value another
    // screen saved meanwhile (Settings, Sidebar, Look on this device) is kept rather than overwritten by an old copy.
    const [unsaved, setUnsaved] = useState<Partial<ViewState> | null>(null);
    const viewSaving = useRef(false);
    // A save refused at this revision waits for the next one (another screen saved first) instead of looping.
    const refusedAt = useRef<string | null>(null);
    const stored = viewState.status === "ready" ? viewState.values : DEFAULT_VIEW_STATE;
    const state = unsaved ? { ...stored, ...unsaved } : stored;
    const look = sidebarLook(state, TOUCH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const styles = useMemo(() => viewStyles(props.theme, config, look), [props.theme, ...Object.values(look)]);
    const ui = useValue(viewUi);
    const setUi = (patch: Partial<typeof ui>) => viewUi.set({ ...viewUi.get(), ...patch });
    const { menu } = ui;
    const expanded = new Set(ui.expanded);
    const setMenu = (next: Menu) => setUi({ menu: next });
    const setExpanded = (next: ReadonlySet<string>) => setUi({ expanded: [...next] });
    // Project names for the Projects filter, from the same visible workspaces.
    const projects = useWorkspaces({ where: (workspace) => isVisible(workspace, state.showBackground), groupBy: (workspace) => ({ key: projectKeyOf(workspace), title: projectTitleOf(workspace) }) }).map((group) => ({ key: group.key, title: group.title ?? "Project" }));
    const toast = useToast();
    const headerRef = useRef<View>(null);
    const openScreen = useValue(screenOpener);
    const [hover] = useState(createHoverTracker);
    useEffect(() => afterPointerMoves(hover.settle, hover.clear), [hover]);
    // The open workspace's chats, latest first, for steps cards shown for every chat.
    const openWorkspaceKey = props.active.workspace?.key ?? null;
    const workspaceChats = useAgents({ where: (agent) => agent.workspace.key === openWorkspaceKey && agent.parentAgentId === null, orderBy: ["lastActivityAt", "desc"] });
    // Unread clears once its workspace is the open one, as Paseo's own unread does, whether or not
    // its row is on screen. A mark made after the workspace became open (marking the open
    // workspace unread) stays until it is opened again.
    const paseo = usePaseo();
    const hosts = useHosts();
    const onlineHosts = hosts.filter((host) => host.status === "online").map((host) => host.serverId);
    const { infoOf, all: workspaceInfos } = useHostWorkspaces(onlineHosts);
    const attentionOf = useWaiting(useHostAttention(onlineHosts), deps.chatLines, useValue(deps.taskHost));
    // The open workspace by host and id: the same id can be another host's workspace.
    const openWorkspace = props.active.workspace;
    if (openedAt.key !== openWorkspaceKey) Object.assign(openedAt, { key: openWorkspaceKey, at: Date.now() });
    const openInfo = openWorkspace ? infoOf(openWorkspace) : null;
    const openMark = openInfo && openInfo !== "loading" ? openInfo.mark : null;
    useEffect(() => {
      if (!openWorkspace || openMark?.kind !== "unread" || Date.parse(openMark.at) >= openedAt.at) return;
      void paseo.workspaces.ref(openWorkspace).setMetadata({ [MARK_KEY]: null }).catch(report(toast, "mark the workspace read"));
    }, [openWorkspace, openMark, paseo, toast]);
    const viewRef = useRef<View>(null);
    const saveState = (next: Partial<ViewState>) => {
      if (viewState.status !== "ready") return;
      setUnsaved((current) => ({ ...current, ...next }));
    };
    // Tells the settings screen that Paseo is showing this view: for this session, and saved for this device, so a plugin
    // reload (an update) doesn't bring back the "still showing its own sidebar" note while Settings hides the sidebar.
    useEffect(() => viewPresence.set(true), []);
    const shownSaved = viewState.status === "ready" && viewState.values.viewShown;
    useEffect(() => {
      if (viewState.status === "ready" && !shownSaved) saveState({ viewShown: true });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [viewState.status, shownSaved]);
    useEffect(() => {
      if (!unsaved || viewState.status !== "ready" || viewSaving.current || refusedAt.current === viewState.revision) return;
      viewSaving.current = true;
      const revision = viewState.revision;
      void viewState.save({ ...viewState.values, ...unsaved }, revision).then((saved) => {
        viewSaving.current = false;
        if (!saved) {
          // Kept and tried again on the next revision; the same refusal twice in a row is said once.
          if (refusedAt.current === null) toast.error("Could not remember this view change on this device");
          refusedAt.current = revision;
          setUnsaved((current) => current && { ...current });
          return;
        }
        refusedAt.current = null;
        // A change made while this one saved is copied so this effect runs again and saves it.
        setUnsaved((current) => (current === unsaved ? null : current && { ...current }));
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unsaved, viewState.status, viewState.status === "ready" ? viewState.revision : null]);

    const filter: Filter = {
      statuses: focusStatuses(state),
      search: "",
      // Projects, changed lines and pins exist on workspaces only; the chat list ignores them.
      projects: config.list === "workspaces" ? state.projectFilter : [],
      hideDone: false,
      changedOnly: config.list === "workspaces" && state.changedOnly,
      pinnedOnly: config.list === "workspaces" && state.pinnedOnly,
    };
    const filters = (filter.projects?.length ?? 0) + Number(filter.hideDone) + Number(filter.changedOnly) + Number(filter.pinnedOnly);
    const updateView = (patch: Partial<ViewConfig>) => void deps.updateView(patch).catch(report(toast, "change the view"));
    const groupsState = useSettings(projectGroupsSettings);
    const groupsDoc = groupsState.status === "ready" ? groupsState.values : EMPTY_PROJECT_GROUPS;
    const groupOrder = useSettings(groupOrderSettings);
    const groupsByLastUsed = groupOrder.status !== "ready" || groupOrder.values.lastUsedFirst;
    const projectsByLastUsed = groupOrder.status === "ready" && groupOrder.values.projectsLastUsedFirst;
    const source = useRows(filter, props, state.showBackground, infoOf, groupsDoc, attentionOf, statusGrouping ? { ...config, groupBy: "status" } : config, statusGrouping);
    // Evaluate recency before the group's existing Show more boundary; never remove records from source/filter counts.
    const recentAgentRefs = useAgents({ where: (agent) => recentActivity([agent.lastActivityAt, agent.updatedAt], +now, RECENT_ACTIVITY_HOURS) });
    const recentWorkspacesFromAgents = useAgents({ where: (agent) => recentActivity([agent.lastActivityAt, agent.updatedAt], +now, RECENT_ACTIVITY_HOURS), groupBy: (agent) => ({ key: agent.workspace.key }) });
    const recentWorkspaceRefs = useWorkspaces({ where: (workspace) => {
      const info = infoOf(workspace.ref);
      return recentActivity([workspace.lastPromptAt, workspace.createdAt, workspace.statusEnteredAt, info && info !== "loading" ? info.lastActive : null, info && info !== "loading" ? info.lastUsed : null], +now, RECENT_ACTIVITY_HOURS);
    } });
    const runningWorkspaceRefs = useWorkspaces({ where: (workspace) => workspace.indicator === "running" || workspace.indicator === "waiting" || workspace.pinnedAt !== null });
    const runningAgentRefs = useAgents({ where: (agent) => agent.status === "running" || agent.status === "initializing" });
    const recentKeys = new Set(config.list === "chats" ? recentAgentRefs.map((ref) => ref.key) : [...recentWorkspaceRefs.map((ref) => ref.key), ...recentWorkspacesFromAgents.map((group) => group.key)]);
    const recentProtectedKeys = new Set([...source.protectedKeys, ...(config.list === "chats" ? runningAgentRefs : runningWorkspaceRefs).map((ref) => ref.key), ...(props.active.workspace ? [props.active.workspace.key] : []), ...(props.active.agent ? [props.active.agent.key] : [])]);
    const baseFilter = { ...filter, statuses: [] };
    const workspaceStates = useWorkspaces({ where: (item) => config.list === "workspaces" && isVisible(item, state.showBackground) && matchesFilter(withMark(item, infoOf, attentionOf), baseFilter), groupBy: (item) => ({ key: JSON.stringify([projectKeyOf(item), withMark(item, infoOf, attentionOf).indicator]) }) });
    const chatStates = useAgents({ where: (item) => {
      const info = infoOf(item.workspace);
      return config.list === "chats" && isSidebarChat(item) && (!info || info === "loading" || info.open || (state.showBackground && info.background)) && chatMatches(permissionSnapshot(item, attentionOf), baseFilter);
    }, groupBy: (item) => ({ key: JSON.stringify([item.workspace.key, chatIndicator(permissionSnapshot(item, attentionOf))]) }) });
    const workspaceProjects = useWorkspaces({ groupBy: (item) => ({ key: projectKeyOf(item) }) });
    const projectByWorkspace = new Map(workspaceProjects.flatMap((group) => group.items.map((item) => [item.key, group.key] as const)));
    const scopedStates: Indicator[] = [];
    const projectStates = new Map<string, Indicator[]>();
    for (const group of config.list === "chats" ? chatStates : workspaceStates) {
      const [key, indicator] = JSON.parse(group.key) as [string, Indicator];
      const project = config.list === "chats" ? projectByWorkspace.get(key) ?? key : key;
      const values = group.items.map(() => indicator);
      scopedStates.push(...values);
      projectStates.set(project, [...(projectStates.get(project) ?? []), ...values]);
    }
    const tabCounts: Record<FocusTab, number> = { all: scopedStates.length, active: scopedStates.filter((value) => FOCUS_TAB_SETUP.active.states.includes(value)).length, asking: scopedStates.filter((value) => FOCUS_TAB_SETUP.asking.states.includes(value)).length };
    const selectedCount = scopedStates.filter((value) => filter.statuses.length === 0 || filter.statuses.includes(value)).length;
    const projectSummaries = new Map([...projectStates].map(([key, values]) => [key, sidebarSummary(values)]));
    const changeGroups = (operation: (doc: ProjectGroups) => ProjectGroups) => void deps.changeGroups(operation).catch(report(toast, "change your groups"));
    // "Your groups" in the workspace list: projects drag between groups (each group a column, each project a card), and
    // groups drag up and down (one column of groups). Both hooks always run, with no columns otherwise.
    const draggable = config.list === "workspaces" && source.nested !== null ? source.nested : [];
    const projectDrag = useBoardDrag(
      draggable.map((group) => ({ column: { id: group.groupId ?? UNGROUPED_DROP }, lanes: [{ key: "", tasks: group.sections.map((section) => ({ id: section.project })) }] })),
      (projectKey, target) => {
        const group = target.column === UNGROUPED_DROP ? null : target.column;
        changeGroups((doc) => (projectsByLastUsed ? dropProjectWhileAutoOrdered(doc, projectKey, group) : dropProject(doc, projectKey, { group, before: target.before })));
      },
      false,
      "vertical",
      0,
    );
    const groupDrag = useBoardDrag(
      [{ column: { id: "groups" }, lanes: [{ key: "", tasks: draggable.flatMap((group) => (group.groupId ? [{ id: group.groupId }] : [])) }] }],
      (groupId, target) => changeGroups((doc) => dropGroup(doc, groupId, target.before)),
      false,
      "vertical",
      0,
    );
    // The Status design's Awaiting, Ongoing and Completed sections drag up and down (one column of three cards); a drop
    // saves the order to the same device setting as Settings, Sidebar, Status group order.
    const saveStatusOrder = (order: StatusSection[]) => {
      if (bottomSettings.status !== "ready") return;
      void bottomSettings.save({ ...bottomSettings.values, statusOrder: order }, bottomSettings.revision).then((ok) => { if (!ok) toast.error("Could not save the section order on this device"); });
    };
    const sectionDrag = useBoardDrag(
      [{ column: { id: "status-sections" }, lanes: [{ key: "", tasks: (statusGrouping ? statusOrder : []).map((id) => ({ id })) }] }],
      (sectionId, target) => {
        const moved = statusOrder.filter((id) => id !== sectionId);
        const at = target.before === null ? moved.length : moved.indexOf(target.before as StatusSection);
        moved.splice(at < 0 ? moved.length : at, 0, sectionId as StatusSection);
        if (moved.join() !== statusOrder.join()) saveStatusOrder(moved);
      },
      false,
      "vertical",
      0,
    );
    const projectScroll = projectDrag.value.scroller("board", false);
    const groupScroll = groupDrag.value.scroller("board", false);
    const sectionScroll = sectionDrag.value.scroller("board", false);
    // One scroller serves every drag.
    const scrollRef = useCallback((view: ScrollView | null) => {
      projectScroll.ref(view);
      groupScroll.ref(view);
      sectionScroll.ref(view);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const dragRoot = useCallback((view: View | null) => {
      projectDrag.root.current = view;
      groupDrag.root.current = view;
      sectionDrag.root.current = view;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const sectionTarget = sectionDrag.value.state?.target ?? null;
    // While projects are ordered by last use, a drop in the project's own group does nothing, so no drop line shows
    // there; in another group the project goes to the end, so the line shows at the end.
    const liftedProject = projectDrag.value.state?.taskId ?? null;
    const liftedFrom = draggable.find((group) => group.sections.some((section) => section.project === liftedProject))?.groupId ?? UNGROUPED_DROP;
    const draggedTo = projectDrag.value.state?.target ?? null;
    const projectTarget = !projectsByLastUsed || !draggedTo ? draggedTo : draggedTo.column === liftedFrom ? null : { ...draggedTo, before: null };
    const groupTarget = groupDrag.value.state?.target ?? null;
    const ready = useValue(deps.workspacesReady);
    const taskHost = useValue(deps.taskHost);
    const missingFolders = useValue(deps.projectMenu.missing);
    useEffect(() => noteShownWorkspace(props.active.workspace), [props.active.workspace?.key]);
    useEffect(() => setOwnLinkHost(() => taskHost), [taskHost]);
    const runtime = useSidebarRuntime(taskHost, now);
    const sections = statusGrouping ? statusLayoutGroups(source.sections, statusOrder) : source.sections;
    const { protectedKeys } = source;

    const dueEntries = reminders.filter((entry) => isDue(entry.reminder, now));
    const dueChatIds = new Set(dueEntries.flatMap((entry) => (entry.agentId ? [entry.agentId] : [])));
    // Task links name the task host's chats only.
    const dueChats = new Map(useAgents({ where: (agent) => agent.hostId === taskHost && dueChatIds.has(agent.id) }).map((ref) => [ref.id, ref]));
    const workspaceReminders = new Map<string, TitledReminder>();
    const document = tasksOf(useValue(deps.tasks));
    for (const entry of reminders) {
      const workspaceId = document.tasks.find((task) => task.id === entry.taskId)?.links.workspaceId;
      const current = workspaceId ? workspaceReminders.get(workspaceId) : undefined;
      if (workspaceId && (!current || entry.reminder.at < current.at)) workspaceReminders.set(workspaceId, { ...entry.reminder, title: entry.title });
    }

    // The same task the pill, picker and /remind act on.
    const chatReminders = new Map<string, TitledReminder>();
    for (const agentId of new Set(reminders.flatMap((entry) => (entry.agentId ? [entry.agentId] : [])))) {
      const task = followUpTask(document, agentId);
      if (task?.reminder) chatReminders.set(agentId, { ...task.reminder, title: task.title });
    }
    const done = (taskId: string) => void deps.apply({ kind: "setReminder", id: taskId, reminder: null }).catch(report(toast, "mark the reminder done"));
    const later = (taskId: string, minutes: number) => {
      const reminder = document.tasks.find((task) => task.id === taskId)?.reminder ?? null;
      void deps.apply({ kind: "snoozeReminder", id: taskId, at: snoozeTime(reminder, minutes, new Date()) }).catch(report(toast, "move the reminder"));
    };
    const labels = [...new Set(workspaceInfos.flatMap((workspace) => workspace.labels))].sort();
    // From the store's latest value, so two changes in one press (a card's fold and its "set" mark) both stay.
    const setExpandedKey = (key: string, on: boolean) => { const latest = viewUi.get().expanded; setExpanded(new Set(on ? [...latest, key] : latest.filter((item) => item !== key))); };
    const shared: Shared = {
      props,
      styles,
      t,
      config,
      now,
      runtime,
      projectSummaries,
      workspaceReminders,
      statuses: filter.statuses,
      chatReminders,
      picker: deps,
      done,
      later,
      openTask: deps.openTask,
      shows: rowShows(config),
      infoOf,
      taskHost,
      chatLines: deps.chatLines,
      attentionOf,
      hosts,
      labels,
      isExpanded: (key) => expanded.has(key),
      setExpanded: setExpandedKey,
      listing: {
        limit: DEFAULT_CHAT_ROWS,
        subLimit: SUB_AGENT_ROWS,
        subAgents: true,
        singleSubAgent: "hide",
        isExpanded: (key) => expanded.has(key),
        openKey: props.active.agent?.key ?? null,
      },
      hover,
      groups: { doc: groupsDoc, change: changeGroups, apply: deps.changeGroups, projectRefs: source.projectRefs, byLastUsed: groupsByLastUsed },
      drag: draggable.length ? { projects: projectDrag.value, groups: groupsByLastUsed ? null : groupDrag.value } : null,
      removeProject: deps.removeProject,
      projectMenu: deps.projectMenu,
      missingFolders,
    };
    const collapsed = new Set(state.collapsed);
    const toggleCollapsed = (key: string) =>
      saveState({ collapsed: collapsed.has(key) ? state.collapsed.filter((item) => item !== key) : [...state.collapsed, key] });
    const nothing = sections.every((section) => section.items.length === 0) && dueEntries.length === 0;
    const remindersFolded = collapsed.has(REMINDERS_GROUP);
    // The first few due reminders, then Show more (Settings, Sidebar, Reminders).
    const reminderLimit = DEFAULT_REMINDER_ROWS;
    const shownReminders = expanded.has(REMINDERS_GROUP) ? dueEntries : dueEntries.slice(0, reminderLimit);

    const activeTags = [
      ...(filter.projects ?? []).map((key) => ({ key, label: projects.find((project) => project.key === key)?.title ?? "Project", color: tileColor(projects.find((project) => project.key === key)?.title ?? ""), remove: () => saveState({ projectFilter: state.projectFilter.filter((item) => item !== key) }) })),
      ...(filter.changedOnly ? [{ key: "changed", label: TOGGLE_LABELS.changedOnly, color: undefined, remove: () => saveState({ changedOnly: false }) }] : []),
      ...(filter.pinnedOnly ? [{ key: "pinned", label: TOGGLE_LABELS.pinnedOnly, color: undefined, remove: () => saveState({ pinnedOnly: false }) }] : []),
    ];

    // One group of rows with its heading, Show more and Show less. The heading follows the group's key.
    const baseShared = shared;
    const baseSource = source;
    const renderSection = (input: RowSource["sections"][number] & { project?: string }, dropColumn?: string, context?: { source: RowSource; shared: Shared; config: ViewConfig; prefix: string }) => {
      const sourceRows = context?.source ?? baseSource;
      const shared = context?.shared ?? baseShared;
      const section = context ? { ...input, key: `${context.prefix}${input.key}` } : input;
      const source = sourceRows;
      const folded = section.title !== null && collapsed.has(section.key);
      // The Pinned section is never shortened: pins are few by choice.
      const limit = input.key === "pinned" ? { ...ROW_LIMIT, enabled: false } : ROW_LIMIT;
      const currentRecentProtected = context ? new Set([...recentProtectedKeys, ...source.protectedKeys]) : recentProtectedKeys;
       const recent = recentRows(section.items, recentKeys, currentRecentProtected, expanded.has(section.key));
       const capped = capRows(recent.rows, currentRecentProtected, limit, expanded.has(section.key));
       const rows = capped.rows;
       const hidden = recent.hidden + capped.hidden;
       const collapsedRecent = recentRows(section.items, recentKeys, currentRecentProtected, false);
       const collapsible = expanded.has(section.key) && (collapsedRecent.hidden > 0 || capRows(collapsedRecent.rows, currentRecentProtected, limit, false).hidden > 0);
      const kind = headingKind(input.key);
      const toggle = () => toggleCollapsed(section.key === "status-layout:completed" ? "status-layout:completed-open" : section.key);
      const heading =
        section.title === null ? null : !context && statusGrouping ? (
          <SidebarSectionHeader title={section.title} count={section.items.length} collapsed={folded} toggle={toggle} anchor={section.key === sections[0]?.key ? headerRef : undefined} next={section.key === sections[0]?.key ? source.onNext : undefined} menu={section.key === sections[0]?.key ? () => setMenu(menu === null ? "view" : null) : undefined} menuOpen={menu !== null} t={t} />
        ) : kind === "workspace" ? (
          <WorkspaceGroupHeading chat={section.items[0] as AgentRef} count={section.items.length} collapsed={folded} onToggle={toggle} shared={shared} />
        ) : kind === "project" ? (
          <ProjectHeading title={section.title} first={(section.items[0] as WorkspaceRef | undefined) ?? null} projectRef={source.projectRefs.get(input.key.slice("project:".length)) ?? null} count={section.items.length} collapsed={folded} onToggle={toggle} shared={shared} />
        ) : (
          <GroupHeading title={section.title} count={section.items.length} collapsed={folded} onToggle={toggle} shared={shared} />
        );
      const card = dropColumn !== undefined && section.project !== undefined ? projectDrag.value.card("", section.project) : undefined;
      return (
        <View key={section.key} ref={card}>
          {dropColumn !== undefined && projectTarget?.column === dropColumn && projectTarget.before === section.project ? <DropLine shared={shared} /> : null}
          {heading}
          {folded ? null : rows.map((reference) => source.renderRow(reference, shared))}
          {!folded && hidden > 0 ? <MoreRow icon="ChevronDown" label="Show more" spoken={`Show ${hidden} more ${source.noun}`} count={hidden} onPress={() => setExpandedKey(section.key, true)} shared={shared} /> : null}
          {!folded && collapsible ? <MoreRow icon="ChevronUp" label="Show less" spoken={`Show fewer ${source.noun}`} onPress={() => setExpandedKey(section.key, false)} shared={shared} /> : null}
        </View>
      );
    };

    const steps = stepsOptions(config.steps);
    // In Activities or in the chat, the plan is drawn there instead (see the chat.timeline section).
    const stepsCards = config.stepsCard !== false && (steps.position === "top" || steps.position === "bottom") ? <StepsCards open={props.active.agent ?? null} chats={workspaceChats} paseo={paseo} t={t} options={steps} onShown={setHasSteps} /> : null;
    const visibleAuxiliary = panelOrder.filter((id) => id !== "main" && (id === "reminders" ? dueEntries.length > 0 : id === "steps" ? !!stepsCards && hasSteps : id === "bots" ? botsVisible : id === "quick-chats" || extraSections.includes(id)));
    const auxiliaryMaxHeight = sidebarHeight > 0 ? sidebarHeight * 0.6 / Math.max(1, visibleAuxiliary.length) : 160;
    // The last panel ends PANE_BOTTOM_INSET above the status bar, as the app rail's last button does: it pulls down over its
    // own gap and the sidebar's 8px footer strip, then keeps that inset.
    const lastPanel = [...visibleAuxiliary].pop();
    // The room at the end of the lowest scrolling area (the last panel, or the main list with none below it), clear of Paseo's
    // floating phone controls.
    const endClearance = sidebarEndClearance(props.layout.compact, Platform.OS);
    // Botwise falls back outside its slot if it disappears, so hide the container without removing the slot.
    const renderPanel = (id: string) => <ScrollView key={id} testID={`morphise-bottom-section-${id}`} nestedScrollEnabled style={{ display: id === "bots" && !botsVisible ? "none" : "flex", flexGrow: 0, flexShrink: 1, minHeight: 0, maxHeight: auxiliaryMaxHeight, marginBottom: id === lastPanel ? PANE_BOTTOM_INSET - FOLDED_CARD_GAP - SIDEBAR_FOOT_STRIP : 0 }} contentContainerStyle={id === lastPanel && endClearance ? { paddingBottom: endClearance } : undefined}>
      {id === "quick-chats" ? <QuickChatSidebarSection props={props} height={sidebarHeight} now={now} initiallyCollapsed waitingForPermission={(hostId, agentId) => shared.attentionOf(hostId).get(agentId)?.reason === "permission"} renderRow={(reference, previewVisible) => <QuickChatRow reference={reference} shared={shared} previewVisible={previewVisible} />} /> : null}
      {id === "bots" ? <View testID="morphise-bots-slot" style={{ minHeight: 0 }} /> : null}
      {!SIDEBAR_PANEL_ORDER.includes(id) ? <View testID={`morphise-section-slot-${id}`} style={{ minHeight: 0 }} /> : null}
      {id === "reminders" && dueEntries.length ? <SidebarAccordion title="Reminders" count={dueEntries.length} t={t} collapsible={false}>{shownReminders.map((entry) => <ReminderRow key={`${entry.taskId}:${entry.reminder.setAt}`} entry={entry} chat={entry.agentId ? dueChats.get(entry.agentId) ?? null : null} shared={shared} />)}{shownReminders.length < dueEntries.length ? <MoreRow icon="ChevronDown" label="Show more" spoken={`Show ${dueEntries.length - shownReminders.length} more reminders`} count={dueEntries.length - shownReminders.length} onPress={() => setExpandedKey(REMINDERS_GROUP, true)} shared={shared} /> : null}{expanded.has(REMINDERS_GROUP) && dueEntries.length > reminderLimit ? <MoreRow icon="ChevronUp" label="Show less" spoken="Show fewer reminders" onPress={() => setExpandedKey(REMINDERS_GROUP, false)} shared={shared} /> : null}</SidebarAccordion> : null}
      {id === "steps" && stepsCards ? <SidebarAccordion title="Steps" t={t} visible={hasSteps} keepMounted>{stepsCards}</SidebarAccordion> : null}
    </ScrollView>;
    return (
      <View ref={viewRef} testID="morphise-sidebar-root" style={[styles.scroll, { minHeight: 0 }]} onLayout={(event) => setSidebarHeight(event.nativeEvent.layout.height)}>
        <ShowTargets navigation={props.navigation} />
        <PopoverHost bounds={viewRef}>
        {statusDesign ? null : (
          <Header menu={menu} setMenu={setMenu} focus={<SidebarFocusDropdown state={state} counts={tabCounts} selectedCount={selectedCount} select={(tab) => saveState(toggleFocus(state, tab))} t={t} />} filters={filters} onNext={source.onNext} headerRef={headerRef} shared={shared} />
        )}
        {activeTags.length ? (
          <View style={styles.tools}>
            {activeTags.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                {activeTags.map((tag) => (
                  <Tag key={tag.key} t={t} label={tag.label} color={tag.color} onRemove={tag.remove} />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        <View testID="morphise-sidebar-bottom" style={{ flex: 1, minHeight: 0, marginBottom: sidebarBottomSpace(props.layout.compact, Platform.OS !== "web") }}>
        {panelOrder.map((id) => id !== "main" ? renderPanel(id) : <View key="main" ref={dragRoot} testID="morphise-main-panel" style={{ flex: 1, minHeight: 0 }}>
      <ScrollView
        testID="morphise-workspace-scroll"
        showsVerticalScrollIndicator={showScrollbar}
        style={[styles.scroll, showScrollbar ? null : HIDDEN_SCROLLBAR]}
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: lastPanel ? 12 : 12 + endClearance }}
        onScroll={(event) => {
          projectScroll.onScroll(event);
          sectionScroll.onScroll(event);
          groupScroll.onScroll(event);
        }}
        onContentSizeChange={(width, height) => {
          projectScroll.onContentSizeChange(width, height);
          sectionScroll.onContentSizeChange(width, height);
          groupScroll.onContentSizeChange(width, height);
        }}
        onLayout={(event) => {
          projectScroll.onLayout(event);
          sectionScroll.onLayout(event);
          groupScroll.onLayout(event);
        }}
        scrollEventThrottle={16}
        scrollEnabled={projectScroll.scrollEnabled && groupScroll.scrollEnabled && sectionScroll.scrollEnabled}
      >
        {!statusGrouping && nothing && !ready ? <LoadingRows shared={shared} /> : null}
        {!statusGrouping && nothing && ready ? <Text style={styles.empty}>{filter.search || filters || filter.statuses.length ? `No ${source.noun} match` : `No ${source.noun} yet`}</Text> : null}
        {statusGrouping ? <View testID="morphise-status-sections" ref={sectionDrag.value.column("status-sections")} style={{ paddingTop: stickyHeaders ? 0 : FIRST_CARD_GAP }}>{statusOrder.map((id, index) => <View key={id} ref={stickyHeaders ? undefined : sectionDrag.value.card("", id)} style={stickyHeaders ? LAYOUT_TRANSPARENT : null}>{sectionTarget?.before === id ? <DropLine shared={shared} /> : null}<StatusSectionView id={id} useRows={useRows} shared={shared} state={state} projects={projects} openSettings={deps.openSidebarSettings} drag={sectionDrag.value} sticky={stickyHeaders ? index : null} details={headerDetails} cardRef={stickyHeaders ? sectionDrag.value.card("", id) : undefined} renderRows={(section, context) => renderSection(section, undefined, context)} /></View>)}{sectionTarget !== null && sectionTarget.before === null ? <DropLine shared={shared} /> : null}</View> : source.nested ? (
          <>
            {sections.filter((section) => section.key === "pinned").map((section) => renderSection(section))}
            <View ref={groupDrag.value.column("groups")}>
              {source.nested.map((group, index) => {
                const folded = collapsed.has(group.key);
                const column = group.groupId ?? UNGROUPED_DROP;
                const columnRef = projectDrag.value.column(column);
                const cardRef = group.groupId ? groupDrag.value.card("", group.groupId) : null;
                // A group is both a column for projects and a card in the column of groups.
                const ref = (view: View | null) => {
                  columnRef(view);
                  cardRef?.(view);
                };
                const lineBefore = groupTarget !== null && (groupTarget.before === group.groupId || (groupTarget.before === null && group.groupId === null));
                return (
                  <View key={group.key} ref={ref}>
                    {lineBefore ? <DropLine shared={shared} /> : null}
                    <UserGroupHeading group={group} index={index} count={group.sections.reduce((sum, section) => sum + section.items.length, 0)} collapsed={folded} onToggle={() => toggleCollapsed(group.key)} shared={shared} />
                    {folded ? null : group.sections.map((section) => renderSection(section, column))}
                    {projectTarget?.column === column && projectTarget.before === null ? <DropLine shared={shared} /> : null}
                  </View>
                );
              })}
              {groupTarget !== null && groupTarget.before === null && !source.nested.some((group) => group.groupId === null) ? <DropLine shared={shared} /> : null}
            </View>
          </>
        ) : (
          sections.map((section) => renderSection(section))
        )}
      </ScrollView>
          <DragGhost drag={projectDrag.value}>{(projectKey) => <DragPill title={draggable.flatMap((group) => group.sections).find((section) => section.project === projectKey)?.title ?? "Project"} shared={shared} />}</DragGhost>
          <DragGhost drag={sectionDrag.value}>{(sectionId) => <DragPill title={STATUS_SECTION_TITLES[sectionId as StatusSection] ?? "Section"} shared={shared} />}</DragGhost>
          <DragGhost drag={groupDrag.value}>{(groupId) => <DragPill title={draggable.find((group) => group.groupId === groupId)?.title ?? "Group"} shared={shared} />}</DragGhost>
          {!statusGrouping && ui.selecting && config.list === "workspaces" ? <BulkBar shown={new Map(sections.flatMap((section) => section.items.map((item) => [item.key, item as WorkspaceRef] as const)))} shared={shared} /> : null}
          <Dropdown t={t} open={menu !== null} onClose={() => setMenu(null)} anchor={headerRef} width={420} maxHeight={560} header={menu === "view" ? <ViewMenuHeader t={t} openSettings={() => (setMenu(null), deps.openSidebarSettings())} /> : undefined}>
            {statusDesign && openScreen ? <MenuItem t={t} icon={DISPATCH_ICON} label="Dispatch: start several agents in new workspaces" onPress={() => { setMenu(null); openScreen({ screenId: DISPATCH_SCREEN_ID }); }} /> : null}
            {statusDesign ? <MenuSection title="Status filter" shared={shared}>{FOCUS_TABS.map((tab) => <FocusOption key={tab} t={t} tab={tab} label={FOCUS_TAB_SETUP[tab].label} accessibilityLabel={`${FOCUS_TAB_SETUP[tab].label}${tabCounts[tab] > 0 ? ` · ${tabCounts[tab]}` : ""}`} count={tabCounts[tab]} checked={focusSelections(state).includes(tab)} onPress={() => saveState(toggleFocus(state, tab))} />)}</MenuSection> : null}
            <ViewMenu update={updateView} shared={shared} />
            <FilterMenu state={state} save={saveState} projects={projects} shared={shared} />
          </Dropdown>
        </View>)}
        </View>
        </PopoverHost>
        <StatusBarHost theme={props.theme} layout={props.layout} />
      </View>
    );
  };
}
