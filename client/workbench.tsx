import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import { SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { PanResponder, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { dueCount } from "../shared/board";
import { activitySettings } from "../shared/activity";
import { ActivityView } from "./activity/view";
import { dropIndex, moveTab, tabOrder, workbenchLast, type WorkbenchView, workbenchViewParam } from "../shared/workbench-tabs";
import { useDeviceChoice, WORKBENCH_NAVIGATION, workbenchSettings } from "./device-choices";
import { Bookmarks } from "./inbox";
import { useValue } from "./profile-store";
import { useReminderClock } from "./reminder-clock";
import type { SurfaceDeps } from "./task-surfaces";
import { tasksOf } from "./task-store";
import { TASKS_SCREEN_ID } from "../shared/task-navigation";
import { createTasksScreen } from "./task-hub";
import { lendScreenOpener } from "./dispatch";
import { Icon, type Tokens, useTokens } from "./ui/kit";
import { StackViewerHost } from "./polish/media/views";
import { FOCUS_SCOPE, useTooltip } from "./web";
import { fontSize, radius } from "../shared/design/tokens";

// Workbench: Tasks, Activity and bookmarked answers, as tabs the user can reorder by dragging (the order is kept on this
// device). Tabs along the top, or a list at the side on wide screens when picked in Settings.

export const WORKBENCH_SCREEN_ID = "workbench";
// Earlier versions opened these two; they still open the Workbench, on the view that now holds what they showed.
export const LEGACY_SCREENS = { tasks: "tasks", inbox: "tasks" } as const;

// Below this width the views sit in a row of tabs instead of a list.
const RAIL_FROM = 720;
const RAIL_WIDTH = 176;
const RAIL_FOLDED = 52;

const askedName = (params: PluginScreenProps["params"]) => (typeof params.view === "string" ? params.view : typeof params.tab === "string" ? params.tab : null);

function viewParam(params: PluginScreenProps["params"]): WorkbenchView | null {
  return workbenchViewParam(askedName(params));
}

// What is due on the task board, kept current: the sidebar item's count.
function useDueCount(deps: SurfaceDeps) {
  const document = tasksOf(useValue(deps.tasks));
  const now = useReminderClock(document.tasks.flatMap((task) => (task.reminder ? [task.reminder] : [])), true);
  return dueCount(document, now);
}

// Each view's tab.
const ENTRIES: Record<WorkbenchView, { label: string; icon: string }> = {
  tasks: { label: "Tasks", icon: "ListTodo" },
  activity: { label: "Activity", icon: "Activity" },
  bookmarks: { label: "Bookmarks", icon: "Bookmark" },
};

// A tab's place along its row, and how it is dragged. The web lifts a tab once the mouse has moved a few pixels with the button
// held; a phone after a long press, so a swipe still scrolls the row. A tab dropped elsewhere in the row moves there.
interface TabDrag {
  dragged: WorkbenchView | null;
  shift: number;
  handlers(view: WorkbenchView): object;
  place(view: WorkbenchView): (node: View | null) => void;
}

function useTabDrag(order: readonly WorkbenchView[], vertical: boolean, reorder: (next: WorkbenchView[]) => void): TabDrag {
  const [dragged, setDragged] = useState<WorkbenchView | null>(null);
  const [shift, setShift] = useState(0);
  // Each tab's view, measured when a drag starts: a tab that only moves gets no layout event, so places are never kept.
  const nodes = useRef(new Map<WorkbenchView, View>());
  const spans = useRef(new Map<WorkbenchView, { start: number; size: number }>());
  const live = useRef({ order, vertical, reorder });
  live.current = { order, vertical, reorder };
  const armed = useRef<WorkbenchView | null>(null);
  const responders = useRef(new Map<WorkbenchView, ReturnType<typeof PanResponder.create>>());
  const responder = (view: WorkbenchView) => {
    const existing = responders.current.get(view);
    if (existing) return existing;
    const along = (gesture: { dx: number; dy: number }) => (live.current.vertical ? gesture.dy : gesture.dx);
    const created = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_event, gesture) => (Platform.OS === "web" ? Math.abs(along(gesture)) > 6 : armed.current === view),
      onPanResponderGrant: () => {
        setDragged(view);
        setShift(0);
        spans.current = new Map();
        for (const [name, node] of nodes.current)
          node.measureInWindow((x, y, width, height) => spans.current.set(name, live.current.vertical ? { start: y, size: height } : { start: x, size: width }));
      },
      onPanResponderMove: (_event, gesture) => setShift(along(gesture)),
      onPanResponderRelease: (_event, gesture) => {
        armed.current = null;
        const span = spans.current.get(view);
        const { order: current, reorder: save } = live.current;
        if (span) {
          const placed = current.flatMap((name) => { const s = spans.current.get(name); return s ? [{ view: name, ...s }] : []; });
          const next = moveTab(current, view, dropIndex(placed, view, span.start + span.size / 2 + along(gesture)));
          if (next.join() !== current.join()) save(next);
        }
        setDragged(null);
        setShift(0);
      },
      onPanResponderTerminate: () => { armed.current = null; setDragged(null); setShift(0); },
      onPanResponderTerminationRequest: () => false,
    });
    responders.current.set(view, created);
    return created;
  };
  return {
    dragged,
    shift,
    handlers: (view) => ({ ...responder(view).panHandlers, onLongPress: Platform.OS === "web" ? undefined : () => { armed.current = view; }, onTouchEnd: () => { armed.current = null; } }),
    place: (view) => (node) => {
      if (node) nodes.current.set(view, node);
      else nodes.current.delete(view);
    },
  };
}

// The dragged tab follows the pointer above the others.
const lifted = (drag: TabDrag, view: WorkbenchView, vertical: boolean) =>
  drag.dragged === view ? { zIndex: 1, opacity: 0.9, transform: [vertical ? { translateY: drag.shift } : { translateX: drag.shift }] } : null;

// One view as a tab along the top, drawn as Paseo draws its chat tabs: a 28 pt chip with a 14 pt icon and a muted
// label; the chosen one filled and in the text colour, a hovered one lightly filled.
function WorkbenchTab({ t, view, selected, onPress, drag }: { t: Tokens; view: WorkbenchView; selected: boolean; onPress(): void; drag: TabDrag }) {
  const { label, icon } = ENTRIES[view];
  const [hovered, setHovered] = useState(false);
  const lit = selected || hovered || drag.dragged === view;
  return (
    <View ref={drag.place(view)} style={lifted(drag, view, false)} {...drag.handlers(view)}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        accessibilityHint="Drag to reorder"
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        testID={`workbench-tab-${view}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 4, height: t.compact ? 32 : 28, paddingHorizontal: 8, marginHorizontal: 2, borderRadius: radius.md, backgroundColor: selected || drag.dragged === view ? t.c.surface2 : hovered ? t.c.surface1 : "transparent" }}
      >
        <Icon name={icon} size={14} color={lit ? t.c.foreground : t.c.foregroundMuted} />
        <Text style={{ fontSize: fontSize.base, color: lit ? t.c.foreground : t.c.foregroundMuted }} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

function RailRow({ t, view, selected, folded, onPress, drag }: { t: Tokens; view: WorkbenchView; selected: boolean; folded: boolean; onPress(): void; drag: TabDrag }) {
  const { label, icon } = ENTRIES[view];
  // Folded to an icon, the view's name shows on hover.
  const tooltip = useTooltip(folded ? label : undefined, t.c);
  return (
    <View ref={drag.place(view)} style={lifted(drag, view, true)} {...drag.handlers(view)}>
      <Pressable
        ref={tooltip}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        accessibilityHint="Drag to reorder"
        onPress={onPress}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          height: t.row,
          paddingHorizontal: 10,
          justifyContent: folded ? "center" : "flex-start",
          borderRadius: t.radius.row,
          backgroundColor: selected || drag.dragged === view ? t.c.surface2 : pressed || hovered ? t.c.surface1 : "transparent",
        })}
        testID={`workbench-view-${view}`}
      >
        <Icon name={icon} size={15} color={selected ? t.c.foreground : t.c.foregroundMuted} />
        {folded ? null : (
          <Text style={{ flex: 1, fontSize: fontSize.base, color: t.c.foreground, fontWeight: selected ? "600" : "400" }} numberOfLines={1}>
            {label}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

export function createWorkbenchScreen(deps: SurfaceDeps, fallback: string | null = null) {
  const fallbackView = fallback ? workbenchViewParam(fallback) : null;
  // Tasks is the board's own screen, drawn inside the Workbench; it reads its list (board, today, archived) from the params.
  const TasksScreen = createTasksScreen(deps, fallback === "tasks" ? null : fallback);
  return function WorkbenchScreen(props: PluginScreenProps) {
    const { theme, layout, params } = props;
    const t = useTokens(theme, layout.compact);
    // The view picked here or asked for when opened, else the view open last on this device.
    const [picked, setView] = useState<WorkbenchView | null>(null);
    // The Activity tab is listed unless Settings, General turns it off (and still opens when a link asks for it).
    const activitySetting = useSettings(activitySettings);
    const activityShown = activitySetting.status !== "ready" || activitySetting.values.enabled;
    const asked = viewParam(params);
    useEffect(() => { if (asked) setView(asked); }, [asked, params]);
    const [width, setWidth] = useState(0);
    const railSettings = useSettings(workbenchSettings);
    const rail = WORKBENCH_NAVIGATION.workbenchNav === "rail" && !layout.compact && width >= RAIL_FROM;
    const [folded, setFolded] = useDeviceChoice(railSettings, "railFolded");
    const [lastBoard, saveLastBoard, lastLoading] = useDeviceChoice(railSettings, "boardTab");
    const [savedOrder, saveOrder] = useDeviceChoice(railSettings, "tabOrder");
    const order = tabOrder(savedOrder);
    const view: WorkbenchView = picked ?? asked ?? fallbackView ?? workbenchLast(lastBoard, activityShown);
    const decided = picked !== null || asked !== null || fallbackView !== null || !lastLoading;
    const shownViews = order.filter((entry) => entry !== "activity" || activityShown || view === "activity");
    const drag = useTabDrag(shownViews, rail, (next) => saveOrder(tabOrder([...next, ...order.filter((entry) => !next.includes(entry))])));
    // A view the user reached (a press, a link, an old screen's address) is the one the next opening returns to.
    const chosen = picked ?? asked ?? fallbackView;
    useEffect(() => {
      if (chosen) saveLastBoard(chosen);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chosen]);
    const openChat = props.navigation ? (agentId: string) => props.navigation!.openAgent({ agentId }) : null;
    const workspaces = useValue(deps.workspaces);
    const content = !decided ? null : view === "bookmarks" ? (
      <Bookmarks t={t} deps={deps} workspaces={workspaces} open={openChat} />
    ) : view === "activity" ? (
      <ActivityView client={deps.client} theme={theme} compact={layout.compact} workspaces={deps.workspaces} />
    ) : (
      <TasksScreen {...props} />
    );

    return (
      <View {...FOCUS_SCOPE} style={{ flex: 1, flexDirection: rail ? "row" : "column", backgroundColor: theme.colors.surface0 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {rail ? (
          <View accessibilityRole="tablist" style={{ width: folded ? RAIL_FOLDED : RAIL_WIDTH, padding: folded ? 6 : 8, gap: 2, borderRightWidth: 1, borderRightColor: t.c.border }}>
            {shownViews.map((entry) => (
              <RailRow key={entry} t={t} view={entry} selected={decided && view === entry} folded={folded} onPress={() => setView(entry)} drag={drag} />
            ))}
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={folded ? "Show the list of views" : "Fold the list of views to icons"}
              onPress={() => setFolded(!folded)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: "row", alignItems: "center", justifyContent: folded ? "center" : "flex-start", gap: 8, height: t.control, paddingHorizontal: 10, borderRadius: t.radius.row, backgroundColor: pressed || hovered ? t.c.surface1 : "transparent" })}
            >
              <Icon name={folded ? "PanelLeftOpen" : "PanelLeftClose"} size={15} color={t.c.foregroundMuted} />
              {folded ? null : <Text style={t.text.meta}>Fold</Text>}
            </Pressable>
          </View>
        ) : (
          <ScrollView horizontal scrollEnabled={drag.dragged === null} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: t.c.border, backgroundColor: t.c.surface0 }} contentContainerStyle={{ height: t.compact ? 44 : 36, alignItems: "center", paddingHorizontal: 4 }} accessibilityRole="tablist">
            {shownViews.map((entry) => (
              <WorkbenchTab key={entry} t={t} view={entry} selected={decided && view === entry} onPress={() => setView(entry)} drag={drag} />
            ))}
          </ScrollView>
        )}
        <View style={{ flex: 1 }}>{content}</View>
      </View>
    );
  };
}

// Workbench's sidebar row: the due-task count (Tasks is a Workbench tab now), reminder toasts, Dispatch navigation and the
// image-stack viewer.
export function createWorkbenchSidebarItem(deps: SurfaceDeps) {
  return function WorkbenchSidebarItem({ currentScreen, openScreen, theme }: PluginSidebarItemProps) {
    const due = useDueCount(deps);
    const announcement = useValue(deps.announcements);
    const toast = useToast();
    // A remount (drawer reopened, view switched) must not replay toasts already shown.
    const shownSeq = useRef(announcement.seq);
    useEffect(() => {
      if (announcement.seq <= shownSeq.current) return;
      shownSeq.current = announcement.seq;
      for (const entry of announcement.entries) toast.show(`Reminder: ${entry.title}${entry.reminder.note ? `. ${entry.reminder.note}` : ""}`, { variant: "info", durationMs: 8000 });
    }, [announcement.seq]);
    // Lend this row's screen opener to the sidebar view's Dispatch button (see screenOpener).
    useEffect(() => lendScreenOpener(openScreen), [openScreen]);
    const active = currentScreen !== null && ([WORKBENCH_SCREEN_ID, TASKS_SCREEN_ID, "tasks", "inbox"].includes(currentScreen.screenId));
    return (
      <>
        <SidebarRow
          icon="LayoutDashboard"
          label="Workbench"
          active={active}
          onPress={() => openScreen({ screenId: WORKBENCH_SCREEN_ID })}
          trailing={due ? <Text testID="workbench-state-count" style={{ fontSize: fontSize.sm, color: theme.colors.foregroundMuted, paddingRight: 8 }}>{due}</Text> : null}
        />
        {/* Always mounted with this row, so it shows the viewer for image stacks in Paseo's own replies. */}
        <StackViewerHost />
      </>
    );
  };
}
