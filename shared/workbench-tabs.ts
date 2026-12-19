// The Workbench's views and the order its tabs are drawn in, which the user sets by dragging a tab.
export const WORKBENCH_VIEWS = ["tasks", "activity", "bookmarks"] as const;
export type WorkbenchView = (typeof WORKBENCH_VIEWS)[number];

/** The saved order, with unknown or repeated names dropped and any view it misses added at the end in the default order. */
export function tabOrder(saved: readonly string[]): WorkbenchView[] {
  const known = saved.filter((name, index): name is WorkbenchView => (WORKBENCH_VIEWS as readonly string[]).includes(name) && saved.indexOf(name) === index);
  return [...known, ...WORKBENCH_VIEWS.filter((view) => !known.includes(view))];
}

/** `order` with `view` moved to `index` (clamped), the others keeping their order. */
export function moveTab<View extends string>(order: readonly View[], view: View, index: number): View[] {
  const rest = order.filter((item) => item !== view);
  if (rest.length === order.length) return [...order];
  const at = Math.max(0, Math.min(rest.length, index));
  return [...rest.slice(0, at), view, ...rest.slice(at)];
}

/**
 * Where a dragged tab lands: the number of other tabs whose middle lies before the pointer. `spans` are the tabs' places
 * along the row (left and width, or top and height in a column) when the drag began, in drawn order, the dragged one included.
 */
export function dropIndex(spans: readonly { view: string; start: number; size: number }[], dragged: string, pointer: number): number {
  return spans.filter((span) => span.view !== dragged && span.start + span.size / 2 < pointer).length;
}

// The view a link or an older screen asks for. Tasks' own lists ("board", "today", "archived") and its old screen open Tasks;
// the removed Agents view and the Inbox before it open the view used last.
export function workbenchViewParam(name: string | null): WorkbenchView | null {
  if (name === "tasks" || name === "board" || name === "today" || name === "archived") return "tasks";
  return name === "activity" || name === "bookmarks" ? name : null;
}

/** The view a stored "open last" name restores; Activity only while it is listed. Older names (Agents, Calendar) open Tasks. */
export function workbenchLast(view: string, activity: boolean): WorkbenchView {
  return view === "bookmarks" ? view : view === "activity" && activity ? "activity" : "tasks";
}
