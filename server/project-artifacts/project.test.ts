import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

// The store root is read when the store module loads; keep it out of the real Paseo home.
beforeAll(() => {
  vi.stubEnv("PASEO_HOME", mkdtempSync(join(tmpdir(), "morphise-artifacts-home-")));
});

function fakePaseo(workspace: Record<string, unknown>, projects: Array<{ projectId: string; projectKey?: string }> = []) {
  return {
    workspaces: { ref: () => ({ refresh: async () => workspace }) },
    projects: { list: vi.fn(async () => ({ projects })) },
  } as never;
}

describe("resolveProject", () => {
  it("keeps a workspace that belongs to no project in a store of its own folder", async () => {
    const { resolveProject, slugFor } = await import("./project");
    const paseo = fakePaseo({ id: "ws-loose", name: "scratch", title: null, projectId: null, projectDisplayName: null, projectCustomName: null, projectRootPath: null, workspaceDirectory: "/tmp/scratch-1" });
    const project = await resolveProject(paseo, "ws-loose");
    expect(project.key).toBe("path:/tmp/scratch-1");
    expect(project.slug).toBe(slugFor("path:/tmp/scratch-1"));
    expect(project.name).toBe("scratch");
  });
});
