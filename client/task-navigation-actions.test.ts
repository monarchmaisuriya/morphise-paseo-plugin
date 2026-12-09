import { expect, it } from "vitest";
import type { PluginActionContribution, PluginClientContext, PluginCommandCenterActionItem } from "@getpaseo/plugin/client";
import { registerTaskNavigationActions } from "./task-navigation-actions";

it("links existing task and Workbench rows to rebindable actions and releases all registrations", () => {
  const actions = new Map<string, PluginActionContribution>();
  const items = new Map<string, PluginCommandCenterActionItem>();
  const opened: unknown[] = [];
  const client = {
    addAction(action: PluginActionContribution) { actions.set(action.id, action); return () => { actions.delete(action.id); }; },
    addCommandCenterItem(item: PluginCommandCenterActionItem) { items.set(item.id, item); return () => { items.delete(item.id); }; },
  } as unknown as PluginClientContext;
  const stop = registerTaskNavigationActions(client, "workbench");
  expect([...actions.keys()]).toEqual(["workbench.agents.open", "tasks.open", "tasks.today.open"]);
  expect([...actions.values()].map((action) => action.context)).toEqual(["global", "global", "global"]);
  expect([...items.values()]).toEqual([
    { id: "morphise-inbox", action: "workbench.agents.open", keywords: ["workbench", "inbox", "waiting", "permission", "failed", "finished", "attention"] },
    { id: "morphise-tasks", action: "tasks.open", keywords: ["workbench", "tasks", "board", "kanban", "todo", "reminders"] },
    { id: "morphise-tasks-today", action: "tasks.today.open", keywords: ["workbench", "tasks", "board", "kanban", "todo", "reminders"] },
  ]);
  const context = { openScreen: (input: unknown) => { opened.push(input); } };
  actions.get("workbench.agents.open")!.run!(context as never);
  actions.get("tasks.open")!.run!(context as never);
  actions.get("tasks.today.open")!.run!(context as never);
  expect(opened).toEqual([
    { screenId: "workbench", params: { view: "agents" } },
    { screenId: "task-hub", params: { view: "board" } },
    { screenId: "task-hub", params: { view: "today" } },
  ]);
  stop();
  expect(actions.size).toBe(0);
  expect(items.size).toBe(0);
});
