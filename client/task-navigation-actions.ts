import type { PluginClientContext } from "@getpaseo/plugin/client";
import { TASKS_SCREEN_ID } from "../shared/task-navigation";

export function registerTaskNavigationActions(client: PluginClientContext, workbenchScreenId: string) {
  const entries = [
    { id: "morphise-inbox", action: "workbench.agents.open", title: "Open Workbench: agents waiting on you", icon: "Hand", keywords: ["workbench", "inbox", "waiting", "permission", "failed", "finished", "attention"], screenId: workbenchScreenId, view: "agents" },
    { id: "morphise-tasks", action: "tasks.open", title: "Open Tasks", icon: "ListTodo", keywords: ["workbench", "tasks", "board", "kanban", "todo", "reminders"], screenId: TASKS_SCREEN_ID, view: "board" },
    { id: "morphise-tasks-today", action: "tasks.today.open", title: "Open today's tasks and reminders", icon: "ListTodo", keywords: ["workbench", "tasks", "board", "kanban", "todo", "reminders"], screenId: TASKS_SCREEN_ID, view: "today" },
  ];
  const removers = entries.flatMap((entry) => [client.addAction({
    id: entry.action,
    title: entry.title,
    icon: entry.icon,
    context: "global",
    run: ({ openScreen }) => openScreen({ screenId: entry.screenId, params: { view: entry.view } }),
  }), client.addCommandCenterItem({ id: entry.id, action: entry.action, keywords: entry.keywords })]);
  return () => [...removers].reverse().forEach((remove) => remove());
}
