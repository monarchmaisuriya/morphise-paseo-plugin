import { expect, it, vi } from "vitest";

vi.mock("./auto-fix/panel", () => ({ createAutoFixSurfaces: () => ({ Panel: () => null, PillIcon: () => null }) }));
vi.mock("./auto-fix/settings", () => ({ AutofixSettingsScreen: () => null }));
vi.mock("./auto-fix/timeline", () => ({ AutofixEventCard: () => null }));
vi.mock("./settings-directory", () => ({ withSettingsDirectory: () => () => null }));
vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));

import { registerAutoFixClient } from "./auto-fix.register";
import type { PluginClientContext } from "@getpaseo/plugin/client";

it("adds and removes Auto-fix headers only as workspace Git eligibility is confirmed", async () => {
  type Observer = { snapshot(value: { entries: unknown[] }): void; update(value: unknown): void };
  let agentObserver!: Observer, workspaceObserver!: Observer;
  const shown = new Set<string>();
  const agentRelease = vi.fn(async () => {}), workspaceRelease = vi.fn(async () => {});
  const remove = () => {};
  const client = {
    paseo: {
      agents: { list: async () => ({ subscription: { subscribe: (observer: Observer) => { agentObserver = observer; return remove; }, release: agentRelease } }) },
      workspaces: { list: async () => ({ subscription: { subscribe: (observer: Observer) => { workspaceObserver = observer; return remove; }, release: workspaceRelease } }) },
    },
    addHeaderButton: ({ workspaceId }: { workspaceId: string }) => { shown.add(workspaceId); return { remove: () => shown.delete(workspaceId), update: remove }; },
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
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "git", projectKind: "non_git" } } });
  expect([...shown]).toEqual([]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "quick", projectKind: "git" } } });
  expect([...shown]).toEqual(["quick"]);
  stop();
  expect([...shown]).toEqual([]);
  expect(agentRelease).toHaveBeenCalledOnce();
  expect(workspaceRelease).toHaveBeenCalledOnce();
});
