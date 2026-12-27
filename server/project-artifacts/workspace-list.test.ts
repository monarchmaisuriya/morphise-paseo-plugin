import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";

test("workspace artifact list excludes sibling workspaces and records with unknown workspace", async () => {
  const home = await mkdtemp(join(tmpdir(), "workspace-artifacts-"));
  vi.stubEnv("PASEO_HOME", home);
  vi.resetModules();
  try {
    const { saveArtifact } = await import("./store");
    const { handleList } = await import("./handlers");
    const { slugFor } = await import("./project");
    const storeKey = slugFor("path:/fixture/project");
    const save = (title: string, workspaceId: string | null, agentId: string) => saveArtifact({ storeKey, title, content: title, filename: `${title}.txt`, agent: { id: agentId, title: null, provider: "dummy" }, workspace: { id: workspaceId, name: workspaceId } });
    await save("Current-chat", "workspace-a", "chat-a");
    await save("Sibling-chat", "workspace-a", "chat-b");
    await save("Other-workspace", "workspace-b", "chat-c");
    await save("Legacy-unknown", null, "chat-d");
    const context = { paseo: { workspaces: { ref: () => ({ refresh: async () => ({ projectId: null, name: "fixture", workspaceDirectory: "/fixture/project" }) }) } } } as never;
    const scoped = await handleList({ workspaceId: "workspace-a", scope: "workspace" }, context);
    expect(scoped.artifacts.map(record => record.title).sort()).toEqual(["Current-chat", "Sibling-chat"]);
    const other = await handleList({ workspaceId: "workspace-b", scope: "workspace" }, context);
    expect(other.artifacts.map(record => record.title)).toEqual(["Other-workspace"]);
    const project = await handleList({ workspaceId: "workspace-a" }, context);
    expect(project.artifacts).toHaveLength(4);
  } finally { vi.unstubAllEnvs(); vi.resetModules(); await rm(home, { recursive: true, force: true }); }
});
