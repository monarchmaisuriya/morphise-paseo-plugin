// Keep older Tasks screen and Workbench links readable after Tasks moves to its own screen.
export const TASKS_SCREEN_ID = "task-hub";
export type TasksStart = "board" | "today" | "archived";
export function tasksRoute(params: Record<string, unknown>, fallback: string | null = null): TasksStart | null {
  const name = typeof params.view === "string" ? params.view : typeof params.tab === "string" ? params.tab : fallback;
  return name === "today" || name === "archived" ? name : name === "tasks" || name === "board" ? "board" : null;
}
export function workbenchLast(view: string, activity: boolean, agents: boolean): "agents" | "activity" | "bookmarks" | "calendar" {
  return view === "calendar" || view === "bookmarks" ? view : view === "activity" && activity ? "activity" : agents ? "agents" : activity ? "activity" : "bookmarks";
}
