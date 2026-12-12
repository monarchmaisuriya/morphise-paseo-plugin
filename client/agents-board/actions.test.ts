import { expect, it } from "vitest";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { boardDetailsWidth, descendantStopTargets, restoreBoardAgent, subAgentPress } from "./actions";

it("uses the clamped panel width after narrowing a previously wide board", () => {
  expect(boardDetailsWidth(900, 1020)).toBe(700);
  expect(1020 - boardDetailsWidth(900, 1020)).toBe(320);
  expect(boardDetailsWidth(380, 1600)).toBe(380);
});

it("captures descendants without adding unrelated or archived children and terminates on cycles", () => {
  expect(descendantStopTargets("parent", [{ id: "child", parentId: "parent", archivedAt: null }, { id: "nested", parentId: "child", archivedAt: null }, { id: "other", parentId: null, archivedAt: null }, { id: "archived", parentId: "parent", archivedAt: "yes" }, { id: "parent", parentId: "nested", archivedAt: null }])).toEqual(["parent", "child", "nested"]);
});

it("restores an archived agent only after the host confirms the archive flag cleared", async () => {
  let archivedAt: string | null = "archived";
  const client = { paseo: { agents: { ref: () => ({ refresh: async () => ({ agent: { archivedAt } }), reload: async () => { archivedAt = null; } }) } } } as unknown as PluginClientContext;
  await restoreBoardAgent(client, "synthetic");
  expect(archivedAt).toBeNull();
});

it("reports unconfirmed restoration instead of claiming success", async () => {
  const client = { paseo: { agents: { ref: () => ({ refresh: async () => ({ agent: { archivedAt: "archived" } }), reload: async () => undefined }) } } } as unknown as PluginClientContext;
  await expect(restoreBoardAgent(client, "synthetic")).rejects.toThrow("did not confirm");
});

it("opens a sub-agent in another workspace in Paseo, and shows one in the same workspace here", () => {
  expect(subAgentPress("w1", { workspaceId: "w2" }, true)).toBe("open");
  expect(subAgentPress("w1", { workspaceId: "w1" }, true)).toBe("show");
  expect(subAgentPress("w1", { workspaceId: null }, true)).toBe("show");
  expect(subAgentPress("w1", { workspaceId: "w2" }, false)).toBe("show");
  expect(subAgentPress(null, { workspaceId: "w2" }, true)).toBe("open");
});
