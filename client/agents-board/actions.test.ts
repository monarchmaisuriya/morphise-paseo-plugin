import { expect, it } from "vitest";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { descendantStopTargets, restoreBoardAgent } from "./actions";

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
