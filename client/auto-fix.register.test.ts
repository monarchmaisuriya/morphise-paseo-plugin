import { expect, it, vi } from "vitest";

vi.mock("./auto-fix/panel", () => ({ createAutoFixSurfaces: () => ({ Panel: () => null, PillIcon: () => null }) }));
vi.mock("./auto-fix/settings", () => ({ AutofixSettingsScreen: () => null }));
vi.mock("./auto-fix/timeline", () => ({ AutofixEventCard: () => null }));
vi.mock("./settings-directory", () => ({ withSettingsDirectory: () => () => null }));
vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));

import { registerAutoFixClient } from "./auto-fix.register";
import type { PluginButton, PluginClientContext } from "@getpaseo/plugin/client";

it("puts an Auto-fix pill under each Git chat's message box, never in the header, as agents and workspaces change", async () => {
  type Observer = { snapshot(value: { entries: unknown[]; pageInfo?: { nextCursor: string | null } }): void; update(value: unknown): void };
  let agentObserver!: Observer, workspaceObserver!: Observer;
  const pills = new Map<string, { workspaceId: string; button: PluginButton }>();
  const headers = vi.fn();
  const openPanel = vi.fn();
  const agentRelease = vi.fn(async () => {}), workspaceRelease = vi.fn(async () => {});
  const remove = () => {};
  const client = {
    paseo: {
      agents: { list: async (options: { page?: { cursor?: string } }) => options.page?.cursor ? { entries: [{ agent: { id: "older", workspaceId: "older-git", background: false } }], pageInfo: { nextCursor: null } } : { subscription: { subscribe: (observer: Observer) => { agentObserver = observer; return remove; }, release: agentRelease } } },
      workspaces: { list: async () => ({ subscription: { subscribe: (observer: Observer) => { workspaceObserver = observer; return remove; }, release: workspaceRelease } }) },
    },
    addHeaderButton: headers,
    addComposerPill: ({ workspaceId, agentId, button }: { workspaceId: string; agentId: string; button: PluginButton }) => { pills.set(agentId, { workspaceId, button }); return { remove: () => pills.delete(agentId), update: (patch: Partial<PluginButton>) => { const pill = pills.get(agentId); if (pill) pill.button = { ...pill.button, ...patch }; } }; },
    openPanel,
    subscribe: () => Object.assign(remove, { ready: Promise.resolve() }),
    rpc: async () => [], addSlashCommand: () => remove, addCommandCenterItem: () => remove,
    addAgentPanel: () => remove, addTimelineRenderer: () => remove, addSettingsScreen: () => remove,
  } as unknown as PluginClientContext;
  const stop = registerAutoFixClient(client);
  await Promise.resolve();
  agentObserver.snapshot({ entries: [{ agent: { id: "a", workspaceId: "git", background: false } }, { agent: { id: "b", workspaceId: "git", background: false } }, { agent: { id: "q", workspaceId: "quick", background: true, metadata: { "morphise.quick-chat": true } } }] });
  expect([...pills.keys()]).toEqual([]);
  workspaceObserver.snapshot({ entries: [{ id: "git", projectKind: "git" }, { id: "quick", projectKind: "non_git" }] });
  expect([...pills.keys()].sort()).toEqual(["a", "b"]);
  expect(headers).not.toHaveBeenCalled();
  const pill = pills.get("a")!;
  expect(pill.workspaceId).toBe("git");
  expect(pill.button.label).toBe("Auto-fix");
  expect(pill.button.title).toBe("Auto-fix: off");
  if (pill.button.behavior.kind !== "action") throw new Error("Expected the pill to open the panel");
  await pill.button.behavior.onPress();
  expect(openPanel).toHaveBeenCalledWith("auto-fix", { workspaceId: "git", agentId: "a" });
  agentObserver.update({ type: "agent_update", payload: { kind: "upsert", agent: { id: "b", workspaceId: "git", archivedAt: "2026-12-05T00:00:00Z" } } });
  expect([...pills.keys()]).toEqual(["a"]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "git", projectKind: "non_git" } } });
  expect([...pills.keys()]).toEqual([]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "quick", projectKind: "git" } } });
  expect([...pills.keys()]).toEqual(["q"]);
  workspaceObserver.update({ type: "workspace_update", payload: { kind: "upsert", workspace: { id: "older-git", projectKind: "git" } } });
  agentObserver.snapshot({ entries: [{ agent: { id: "q", workspaceId: "quick", background: true, metadata: { "morphise.quick-chat": true } } }], pageInfo: { nextCursor: "older-page" } });
  await Promise.resolve();
  expect([...pills.keys()]).toEqual(["q", "older"]);
  stop();
  expect([...pills.keys()]).toEqual([]);
  expect(agentRelease).toHaveBeenCalledOnce();
  expect(workspaceRelease).toHaveBeenCalledOnce();
});
