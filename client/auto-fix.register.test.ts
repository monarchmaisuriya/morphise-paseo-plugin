import { expect, it, vi } from "vitest";

vi.mock("./auto-fix/panel", () => ({ createAutoFixSurfaces: () => ({ Panel: () => null, PillIcon: () => null }) }));
vi.mock("./auto-fix/settings", () => ({ AutofixSettingsScreen: () => null }));
vi.mock("./auto-fix/timeline", () => ({ AutofixEventCard: () => null }));
vi.mock("./settings-directory", () => ({ withSettingsDirectory: () => () => null }));
vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));

import { registerAutoFixClient } from "./auto-fix.register";
import type { PluginButton, PluginClientContext } from "@getpaseo/plugin/client";

it("adds and removes Auto-fix headers only as workspace Git eligibility is confirmed", async () => {
  type Observer = { snapshot(value: { entries: unknown[]; pageInfo?: { nextCursor: string | null } }): void; update(value: unknown): void };
  let agentObserver!: Observer, workspaceObserver!: Observer;
  const shown = new Set<string>();
  const buttons = new Map<string, PluginButton>();
  const openPanel = vi.fn();
  const agentRelease = vi.fn(async () => {}), workspaceRelease = vi.fn(async () => {});
  const remove = () => {};
  const client = {
    paseo: {
      agents: { list: async (options: { page?: { cursor?: string } }) => options.page?.cursor ? { entries: [{ agent: { id: "older", workspaceId: "older-git", background: false } }], pageInfo: { nextCursor: null } } : { subscription: { subscribe: (observer: Observer) => { agentObserver = observer; return remove; }, release: agentRelease } } },
      workspaces: { list: async () => ({ subscription: { subscribe: (observer: Observer) => { workspaceObserver = observer; return remove; }, release: workspaceRelease } }) },
    },
    addHeaderButton: ({ workspaceId, button }: { workspaceId: string; button: PluginButton }) => { shown.add(workspaceId); buttons.set(workspaceId, button); return { remove: () => { shown.delete(workspaceId); buttons.delete(workspaceId); }, update: (button: PluginButton) => buttons.set(workspaceId, button) }; },
    openPanel,
    subscribe: () => Object.assign(remove, { ready: Promise.resolve() }),
    rpc: async () => [], addSlashCommand: () => remove, addCommandCenterItem: () => remove,
    addAgentPanel: () => remove, addTimelineRenderer: () => remove, addSettingsScreen: () => remove,
  } as unknown as PluginClientContext;
  const stop = registerAutoFixClient(client);
  await Promise.resolve();
  agentObserver.snapshot({ entries: [{ agent: { id: "a", workspaceId: "git", background: false } }, { agent: { id: "q", workspaceId: "quick", background: true, metadata: { "morphise.quick-chat": true } } }] });
  expect([...shown]).toEqual([]);
  workspaceObserver.snapshot({ entries: [{ id: "git", projectKind: "git" }, { id: "quick", projectKind: "non_git" }] });
  expect([...shown]).toEqual(["git"]);
  const menu = buttons.get("git")!.behavior;
  expect(menu.kind).toBe("menu");
  if (menu.kind !== "menu") throw new Error("Expected native Auto-fix menu");
  const entry = menu.items[0];
  if (entry.kind !== "item" || entry.behavior.kind !== "action") throw new Error("Expected explicit chat action");
  expect(entry.title).toBe("Untitled chat · off");
  expect(openPanel).not.toHaveBeenCalled();
  await entry.behavior.onPress();
  expect(openPanel).toHaveBeenCalledWith("auto-fix", { workspaceId: "git", agentId: "a" });
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "git", projectKind: "non_git" } } });
  expect([...shown]).toEqual([]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "quick", projectKind: "git" } } });
  expect([...shown]).toEqual(["quick"]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "older-git", projectKind: "git" } } });
  agentObserver.snapshot({ entries: [{ agent: { id: "q", workspaceId: "quick", background: true, metadata: { "morphise.quick-chat": true } } }], pageInfo: { nextCursor: "older-page" } });
  await Promise.resolve();
  expect([...shown]).toEqual(["quick", "older-git"]);
  stop();
  expect([...shown]).toEqual([]);
  expect(agentRelease).toHaveBeenCalledOnce();
  expect(workspaceRelease).toHaveBeenCalledOnce();
});
