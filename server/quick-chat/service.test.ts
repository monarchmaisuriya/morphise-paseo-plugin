import { mkdtemp, mkdir, writeFile, rm, symlink, realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { QUICK_CHAT_KEY } from "../../shared/quick-chat";
import { QuickChatService, quickChatAgentId } from "./service";

const folders: string[] = [];
afterEach(async () => { await Promise.all(folders.splice(0).map((path) => rm(path, { recursive: true, force: true }))); });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "morphise-quick-chat-")); folders.push(root);
  const cwd = join(root, "workspaces", "owned"); await mkdir(cwd, { recursive: true }); await writeFile(join(cwd, "idea.txt"), "synthetic");
  let source = { id: "source", title: "An idea", cwd, workspaceId: "scratch", metadata: { [QUICK_CHAT_KEY]: true }, updatedAt: "2026-01-01", status: "idle", pendingPermissions: [], activeTurn: null, model: "test", provider: "fake", archivedAt: null };
  const agents = new Map<string, unknown>([[source.id, source]]);
  const creations: Record<string, unknown>[] = [];
  let uncertain = false;
  let onTargets = () => {};
  const target = { id: "project", title: "Test project", name: "project", projectDisplayName: "Test", workspaceDirectory: "/synthetic/project", projectRootPath: "/synthetic/project", background: false };
  const api = {
    agents: { ref: (id: string) => ({ refresh: async () => agents.has(id) ? { agent: agents.get(id) } : null, timeline: { refetch: async () => ({ staleCursor: false, gap: false, entries: [{ item: { type: "user_message", text: "capture an idea" } }], hasOlder: false }) } }), list: async () => ({ entries: [...agents.values()].map((agent) => ({ agent })), pageInfo: { hasMore: false } }) },
    workspaces: { list: async () => { onTargets(); return { entries: [target], pageInfo: { hasMore: false } }; }, ref: () => ({ agents: { create: async (input: Record<string, unknown>) => { creations.push(input); const agent = { id: input.agentId, workspaceId: "project", metadata: input.metadata }; agents.set(String(input.agentId), agent); if (uncertain) throw new Error("Synthetic response lost"); return agent; } } }) },
  } as unknown as PluginHandlerContext["paseo"];
  const update = () => { source = { ...source, updatedAt: "changed" }; agents.set(source.id, source); };
  return { root, cwd, api, creations, service: new QuickChatService(root), update, changeDuringTargets: () => { onTargets = update; }, loseResponse: () => { uncertain = true; } };
}

describe("independent Quick Chat handoff", () => {
  it("prepares a new project workspace without writes and recovers combined creation without replay", async () => {
    const f = await fixture();
    const project = { projectId: "registered", projectDisplayName: "Support", projectRootPath: "/synthetic/support", projectKind: "git" };
    let workspace: Record<string, unknown> | null = null;
    let agent: Record<string, unknown> | null = null;
    const creates: Record<string, unknown>[] = [];
    const api = { ...f.api, projects: { list: async () => ({ projects: [project] }) }, agents: { ...f.api.agents, ref: (id: string) => agent?.id === id ? { refresh: async () => ({ agent }) } : f.api.agents.ref(id) }, workspaces: { ...f.api.workspaces, create: async (input: Record<string, unknown>) => { creates.push(input); const initial = input.agent as Record<string, unknown>; agent = { id: initial.agentId, workspaceId: input.workspaceId, metadata: initial.metadata }; workspace = { id: input.workspaceId, projectId: "registered", metadata: input.metadata }; throw new Error("Synthetic combined response lost"); }, ref: () => ({ refresh: async () => workspace }) } } as unknown as PluginHandlerContext["paseo"];
    const preview = await f.service.prepare(api, "source", undefined, { projectId: "registered", mode: "worktree", baseRef: "main" });
    expect(creates).toHaveLength(0);
    expect(preview.newWorkspace).toMatchObject({ mode: "worktree", baseRef: "main", projectRoot: "/synthetic/support" });
    await expect(f.service.continue(api, preview.previewId, "Reviewed context")).rejects.toThrow("Synthetic combined response lost");
    expect(creates).toHaveLength(1);
    expect(creates[0]).toMatchObject({ background: false, source: { kind: "worktree", action: "branch-off", projectId: "registered", cwd: "/synthetic/support", refName: "main" }, agent: { cwd: "/synthetic/support", prompt: "Reviewed context" } });
    expect(await new QuickChatService(f.root).recover(api, preview.previewId)).toMatchObject({ workspaceId: creates[0].workspaceId });
    expect(creates).toHaveLength(1);
    workspace = { id: creates[0].workspaceId, projectId: "wrong-project", metadata: creates[0].metadata };
    await expect(new QuickChatService(f.root).recover(api, preview.previewId)).rejects.toThrow("workspace identity");
    workspace = { id: creates[0].workspaceId, projectId: "registered", metadata: {} };
    await expect(new QuickChatService(f.root).recover(api, preview.previewId)).rejects.toThrow("workspace identity");
    agent = { id: (creates[0].agent as Record<string, unknown>).agentId, workspaceId: creates[0].workspaceId, metadata: {} };
    await expect(new QuickChatService(f.root).recover(api, preview.previewId)).rejects.toThrow("destination identity");
    agent = null;
    await expect(new QuickChatService(f.root).recover(api, preview.previewId)).rejects.toThrow("may have been created");
    expect(creates).toHaveLength(1);
  });
  it("creates shared-folder workspaces only after review and rejects invalid project choices", async () => {
    const f = await fixture();
    let root = "/synthetic/directory";
    const creates: Record<string, unknown>[] = [];
    const api = { ...f.api, projects: { list: async () => ({ projects: [{ projectId: "directory", projectDisplayName: "Notes", projectRootPath: root, projectKind: "directory" }] }) }, workspaces: { ...f.api.workspaces, create: async (input: Record<string, unknown>) => { creates.push(input); return { id: input.workspaceId }; } } } as unknown as PluginHandlerContext["paseo"];
    await expect(f.service.prepare(api, "source", undefined, { projectId: "missing", mode: "directory" })).rejects.toThrow("no longer registered");
    await expect(f.service.prepare(api, "source", undefined, { projectId: "directory", mode: "worktree" })).rejects.toThrow("requires a Git project");
    const preview = await f.service.prepare(api, "source", undefined, { projectId: "directory", mode: "directory" });
    expect(creates).toHaveLength(0);
    await f.service.continue(api, preview.previewId, "Reviewed directory context");
    expect(creates[0]).toMatchObject({ source: { kind: "directory", projectId: "directory", path: root }, agent: { cwd: root, prompt: "Reviewed directory context" } });
    const stale = await f.service.prepare(api, "source", undefined, { projectId: "directory", mode: "directory" });
    root = "/synthetic/changed";
    await expect(f.service.continue(api, stale.previewId, "Do not send")).rejects.toThrow("root or kind changed");
    expect(creates).toHaveLength(1);
  });
  it("retains project identity across destination pages and excludes unavailable workspaces", async () => {
    const f = await fixture();
    const base = { title: "Unrelated task", name: "task", projectDisplayName: "pushowl-support-agent", workspaceDirectory: "/synthetic/worktrees/fox", projectRootPath: "/synthetic/pushowl-support-agent", background: false, internal: false, archivingAt: null };
    const api = { workspaces: { list: async (input: { page: { cursor?: string } }) => input.page.cursor ? { entries: [{ ...base, id: "second" }, { ...base, id: "hidden", internal: true }], pageInfo: { hasMore: false } } : { entries: [{ ...base, id: "first" }], pageInfo: { hasMore: true, nextCursor: "next" } } } } as unknown as PluginHandlerContext["paseo"];
    expect(await f.service.targets(api)).toEqual([{ id: "first", title: "Unrelated task", directory: base.workspaceDirectory, projectName: base.projectDisplayName, projectRoot: base.projectRootPath }, { id: "second", title: "Unrelated task", directory: base.workspaceDirectory, projectName: base.projectDisplayName, projectRoot: base.projectRootPath }]);
    expect(await f.service.readiness(f.api, "source")).toBeNull();
  });
  it("offers a workspace that belongs to no project by its own folder, with no project", async () => {
    const f = await fixture();
    const loose = { id: "loose", title: null, name: "scratch", projectDisplayName: null, workspaceDirectory: "/synthetic/scratch", projectRootPath: null, background: false, internal: false, archivingAt: null };
    const api = { workspaces: { list: async () => ({ entries: [loose], pageInfo: { hasMore: false } }) } } as unknown as PluginHandlerContext["paseo"];
    expect(await f.service.targets(api)).toEqual([{ id: "loose", title: "scratch", directory: "/synthetic/scratch" }]);
  });
  it("leaves new agent titles to Paseo and names exact save locations", async () => {
    const f = await fixture();
    let input: Record<string, unknown> = {};
    const api = { workspaces: { create: async (value: Record<string, unknown>) => { input = value; return { id: "scratch", setMetadata: async () => {} }; } } } as unknown as PluginHandlerContext["paseo"];
    const created = await f.service.start(api, "t-title-synthetic", "fake/test");
    const agent = input.agent as { title?: string; config: { systemPrompt: string } };
    expect(agent.title).toBeUndefined();
    expect(agent.config.systemPrompt).toContain(JSON.stringify(created.directory));
    expect(agent.config.systemPrompt).toContain(JSON.stringify(join(created.directory, "docs")));
    expect(agent.config.systemPrompt).toContain("absolute path");
    expect(agent.config.systemPrompt).toContain("Do not claim");
  });
  it("returns the actual chat title and both absolute storage paths", async () => {
    const f = await fixture();
    expect(await f.service.list(f.api)).toEqual([{ id: "source", title: "An idea", workspaceId: "scratch", directory: f.cwd, docsDirectory: join(f.cwd, "docs"), provider: "fake", archivedAt: null, createdAt: "", updatedAt: "2026-01-01" }]);
  });
  it("does not disclose paths for marked but unowned, missing or escaped folders", async () => {
    const f = await fixture();
    const outside = await mkdtemp(join(tmpdir(), "morphise-outside-")); folders.push(outside);
    const escaped = join(f.root, "workspaces", "escaped"); await symlink(outside, escaped);
    const api = { agents: { list: async () => ({ entries: [outside, join(f.root, "missing"), escaped].map((cwd, i) => ({ agent: { id: String(i), title: "Keep title", workspaceId: "scratch", cwd, metadata: { [QUICK_CHAT_KEY]: true } } })), pageInfo: { hasMore: false } }) } } as unknown as PluginHandlerContext["paseo"];
    expect((await f.service.list(api)).map(({ id, directory, docsDirectory }) => ({ id, directory, docsDirectory }))).toEqual([{ id: "0", directory: undefined, docsDirectory: undefined }, { id: "1", directory: undefined, docsDirectory: undefined }, { id: "2", directory: undefined, docsDirectory: undefined }]);
  });
  it("archives and restores the same owned agent and does not repeat an already applied action", async () => {
    const f = await fixture();
    let archivedAt: string | null = null;
    let archives = 0, restores = 0;
    const record = { id: "owned", cwd: f.cwd, metadata: { [QUICK_CHAT_KEY]: true }, workspaceId: "scratch" };
    const api = { agents: { ref: () => ({ refresh: async () => ({ agent: { ...record, archivedAt } }), archive: async () => { archives++; archivedAt = "2026-01-01"; }, reload: async () => { restores++; archivedAt = null; } }) } } as unknown as PluginHandlerContext["paseo"];
    expect(await f.service.setArchived(api, "owned", true)).toEqual({ ok: true });
    expect(await f.service.setArchived(api, "owned", true)).toEqual({ ok: true });
    expect(archives).toBe(1);
    expect(await f.service.setArchived(api, "owned", false)).toEqual({ ok: true });
    expect(await f.service.setArchived(api, "owned", false)).toEqual({ ok: true });
    expect(restores).toBe(1);
  });
  it("rejects lifecycle writes outside the scratch ownership boundary", async () => {
    const f = await fixture(); let writes = 0;
    const api = { agents: { ref: () => ({ refresh: async () => ({ agent: { id: "outsider", cwd: f.root, metadata: { [QUICK_CHAT_KEY]: true } } }), archive: async () => { writes++; }, reload: async () => { writes++; } }) } } as unknown as PluginHandlerContext["paseo"];
    await expect(f.service.setArchived(api, "outsider", true)).rejects.toThrow("Only an owned");
    await expect(f.service.setArchived(api, "outsider", false)).rejects.toThrow("Only an owned");
    expect(writes).toBe(0);
  });
  it("excludes archives by default and requests them only for the inclusive list", async () => {
    const f = await fixture(); const filters: unknown[] = [];
    const api = { agents: { list: async (input: { filter: unknown }) => { filters.push(input.filter); return { entries: [{ agent: { id: "archived", title: "Older idea", workspaceId: "scratch", cwd: f.cwd, metadata: { [QUICK_CHAT_KEY]: true }, archivedAt: "2026-01-01", provider: "fake" } }], pageInfo: { hasMore: false } }; } } } as unknown as PluginHandlerContext["paseo"];
    expect(await f.service.list(api)).toEqual([]);
    expect((await f.service.list(api, true)).map((chat) => chat.id)).toEqual(["archived"]);
    expect(filters).toEqual([{ includeBackground: true, includeArchived: false }, { includeBackground: true, includeArchived: true }]);
  });
  it("rejects missing ownership, helpers, missing folders and symlink escapes without native writes", async () => {
    const f = await fixture(); const outside = await mkdtemp(join(tmpdir(), "morphise-archive-outside-")); folders.push(outside);
    const escaped = join(f.root, "workspaces", "escape"); await symlink(outside, escaped);
    let writes = 0;
    const records: Record<string, unknown> = { unmarked: { cwd: f.cwd }, helper: { cwd: f.cwd, background: true, labels: { "paseo.parent-agent-id": "parent" }, metadata: { [QUICK_CHAT_KEY]: true } }, missing: { cwd: join(f.root, "gone"), metadata: { [QUICK_CHAT_KEY]: true } }, escape: { cwd: escaped, metadata: { [QUICK_CHAT_KEY]: true } } };
    const api = { agents: { ref: (id: string) => ({ refresh: async () => ({ agent: { id, ...records[id] as object } }), archive: async () => { writes++; }, reload: async () => { writes++; } }) } } as unknown as PluginHandlerContext["paseo"];
    await expect(f.service.setArchived(api, "unmarked", true)).rejects.toThrow("Only an owned");
    await expect(f.service.setArchived(api, "helper", false)).rejects.toThrow("Only an owned");
    await expect(f.service.setArchived(api, "missing", true)).rejects.toThrow("folder may be missing");
    await expect(f.service.setArchived(api, "escape", false)).rejects.toThrow("Only an owned");
    expect(writes).toBe(0);
  });
  it("does not report success when the native archive state is unchanged", async () => {
    const f = await fixture();
    const api = { agents: { ref: () => ({ refresh: async () => ({ agent: { id: "owned", cwd: f.cwd, metadata: { [QUICK_CHAT_KEY]: true }, archivedAt: null } }), archive: async () => {} }) } } as unknown as PluginHandlerContext["paseo"];
    await expect(f.service.setArchived(api, "owned", true)).rejects.toThrow("did not confirm");
  });
  it("rejects overlapping archive/restore requests and reconciles a lost response without replay", async () => {
    const f = await fixture(); let archivedAt: string | null = null;
    let finish!: () => void; let entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    let writes = 0;
    const api = { agents: { ref: () => ({ refresh: async () => ({ agent: { id: "owned", cwd: f.cwd, metadata: { [QUICK_CHAT_KEY]: true }, archivedAt } }), archive: async () => { writes++; entered(); await new Promise<void>((resolve) => { finish = resolve; }); archivedAt = "2026-01-01"; throw new Error("Lost archive response"); }, reload: async () => { writes++; archivedAt = null; } }) } } as unknown as PluginHandlerContext["paseo"];
    const first = f.service.setArchived(api, "owned", true);
    await started;
    await expect(f.service.setArchived(api, "owned", true)).rejects.toThrow("already in progress");
    await expect(f.service.setArchived(api, "owned", false)).rejects.toThrow("already in progress");
    finish();
    await expect(first).rejects.toThrow("Lost archive response");
    expect(await f.service.setArchived(api, "owned", true)).toEqual({ ok: true });
    expect(writes).toBe(1);
  });
  it("prepares without creating and creates context once while keeping original files", async () => {
    const f = await fixture();
    const preview = await f.service.prepare(f.api, "source", "project");
    expect(f.creations).toHaveLength(0);
    expect(preview.files).toEqual(["idea.txt"]);
    const destination = await f.service.continue(f.api, preview.previewId, preview.text);
    expect(destination.warning).toBeNull();
    expect(f.creations).toHaveLength(1);
    expect(f.creations[0].config).toEqual({ provider: "fake/test" });
    expect(await f.service.continue(f.api, preview.previewId, preview.text)).toEqual(destination);
    expect(f.creations).toHaveLength(1);
  });
  it("recovers a destination after restart without replaying uncertain creation", async () => {
    const f = await fixture(); const preview = await f.service.prepare(f.api, "source", "project"); f.loseResponse();
    await expect(f.service.continue(f.api, preview.previewId, preview.text)).rejects.toThrow("Synthetic response lost");
    const result = await new QuickChatService(f.root).recover(f.api, preview.previewId);
    expect(result.workspaceId).toBe("project");
    expect(result.warning).toContain("response was not confirmed");
    expect(f.creations).toHaveLength(1);
  });
  it("rejects a stale preview before creating a project agent", async () => {
    const f = await fixture(); const preview = await f.service.prepare(f.api, "source", "project"); f.update();
    await expect(f.service.continue(f.api, preview.previewId, preview.text)).rejects.toThrow("source changed");
    expect(f.creations).toHaveLength(0);
  });
  it("rechecks source activity after awaited target discovery and journal writing", async () => {
    const f = await fixture(); const preview = await f.service.prepare(f.api, "source", "project"); f.changeDuringTargets();
    await expect(f.service.continue(f.api, preview.previewId, preview.text)).rejects.toThrow("source changed before creation");
    expect(f.creations).toHaveLength(0);
  });
  it("fails closed on a corrupt recovery record without replaying", async () => {
    const f = await fixture(); await mkdir(join(f.root, "operations"));
    await writeFile(join(f.root, "operations", "12345678-1234-4234-8234-123456789abc.json"), '{"stage":"complete"}');
    await expect(f.service.recover(f.api, "12345678-1234-4234-8234-123456789abc")).rejects.toThrow("saved handoff record is invalid");
    expect(f.creations).toHaveLength(0);
  });
  it("rejects chats outside the owned scratch boundary", async () => {
    const f = await fixture();
    await expect(f.service.source(f.api, "not-owned")).rejects.toThrow("Morphise Quick Chat");
    expect(await f.service.decorate("/synthetic/missing")).toBeNull();
  });
});

describe("deleting an archived Quick Chat", () => {
  // Paseo with one owned chat. `deleted` follows the CLI delete; `others` are other agents' folders.
  async function setup(options: { archived?: boolean; cliFails?: boolean; cliFailsAfterDeleting?: boolean; staysListed?: boolean; othersInFolder?: boolean; otherInParent?: boolean; trashFails?: boolean } = {}) {
    const f = await fixture();
    let deleted = false;
    const calls: string[] = [];
    const record = { id: "owned", cwd: f.cwd, metadata: { [QUICK_CHAT_KEY]: true }, workspaceId: "scratch", archivedAt: options.archived === false ? null : "2026-12-01T00:00:00.000Z" };
    const api = {
      agents: {
        ref: () => ({ refresh: async () => (deleted && !options.staysListed ? null : { agent: record }) }),
        list: async () => ({ entries: options.othersInFolder ? [{ agent: { id: "other", cwd: join(f.cwd) } }] : options.otherInParent ? [{ agent: { id: "other", cwd: join(f.root, "workspaces") } }] : [], pageInfo: { hasMore: false } }),
      },
    } as unknown as PluginHandlerContext["paseo"];
    const service = new QuickChatService(f.root, {
      deleteAgent: async (id) => { calls.push(`delete ${id}`); if (options.cliFails) return { ok: false, error: "daemon unreachable" }; deleted = true; return options.cliFailsAfterDeleting ? { ok: false, error: "paseo agent delete took too long" } : { ok: true }; },
      trash: async (path) => { calls.push(`trash ${path}`); if (options.trashFails) return { ok: false, message: "read-only volume" }; await rm(path, { recursive: true }); return { ok: true, message: null }; },
    });
    return { f, api, service, calls };
  }

  it("deletes the chat with Paseo, then moves its folder to the Trash", async () => {
    const { f, api, service, calls } = await setup();
    const folder = await realpath(f.cwd);
    expect(await service.remove(api, "owned")).toEqual({ ok: true, folder: "trashed" });
    expect(calls).toEqual(["delete owned", `trash ${folder}`]);
    expect(existsSync(f.cwd)).toBe(false);
  });

  it("refuses an active chat: it must be archived first, and nothing is touched", async () => {
    const { f, api, service, calls } = await setup({ archived: false });
    await expect(service.remove(api, "owned")).rejects.toThrow("Archive this chat before deleting it");
    expect(calls).toEqual([]);
    expect(existsSync(f.cwd)).toBe(true);
  });

  it("refuses a chat outside Morphise's scratch folder", async () => {
    const { f, service, calls } = await setup();
    const api = { agents: { ref: () => ({ refresh: async () => ({ agent: { id: "outsider", cwd: f.root, metadata: { [QUICK_CHAT_KEY]: true }, archivedAt: "2026-12-01" } }) }) } } as unknown as PluginHandlerContext["paseo"];
    await expect(service.remove(api, "outsider")).rejects.toThrow("Only an owned");
    expect(calls).toEqual([]);
  });

  it("keeps the folder when Paseo's delete fails or Paseo still lists the chat", async () => {
    const failed = await setup({ cliFails: true });
    await expect(failed.service.remove(failed.api, "owned")).rejects.toThrow("Paseo did not delete the chat: daemon unreachable");
    expect(failed.calls).toEqual(["delete owned"]);
    expect(existsSync(failed.f.cwd)).toBe(true);
    const listed = await setup({ staysListed: true });
    await expect(listed.service.remove(listed.api, "owned")).rejects.toThrow("still lists this chat");
    expect(existsSync(listed.f.cwd)).toBe(true);
  });

  it("keeps the folder when another chat still works in it", async () => {
    const { f, api, service, calls } = await setup({ othersInFolder: true });
    expect(await service.remove(api, "owned")).toEqual({ ok: true, folder: "kept" });
    expect(calls).toEqual(["delete owned"]);
    expect(existsSync(f.cwd)).toBe(true);
  });

  it("says where the folder is when it cannot go to the Trash", async () => {
    const { f, api, service } = await setup({ trashFails: true });
    await expect(service.remove(api, "owned")).rejects.toThrow(`could not be moved to the Trash: read-only volume. The folder is still at ${await realpath(f.cwd)}`);
  });

  it("trashes the folder when Paseo's delete finished after its command gave up", async () => {
    const { f, api, service, calls } = await setup({ cliFailsAfterDeleting: true });
    const folder = await realpath(f.cwd);
    expect(await service.remove(api, "owned")).toEqual({ ok: true, folder: "trashed" });
    expect(calls).toEqual(["delete owned", `trash ${folder}`]);
    expect(existsSync(f.cwd)).toBe(false);
  });

  it("keeps the folder when a chat works in a folder that holds it", async () => {
    const { f, api, service, calls } = await setup({ otherInParent: true });
    expect(await service.remove(api, "owned")).toEqual({ ok: true, folder: "kept" });
    expect(calls).toEqual(["delete owned"]);
    expect(existsSync(f.cwd)).toBe(true);
  });

  it("finds an already-deleted chat's folder by its name and sends it to the Trash", async () => {
    const { f, service, calls } = await setup();
    const api = { agents: { ref: () => ({ refresh: async () => null }), list: async () => ({ entries: [], pageInfo: { hasMore: false } }) } } as unknown as PluginHandlerContext["paseo"];
    const folder = await realpath(f.cwd);
    expect(await service.remove(api, quickChatAgentId("owned"))).toEqual({ ok: true, folder: "trashed" });
    expect(calls).toEqual([`trash ${folder}`]);
  });

  it("reports a chat that is already gone as done", async () => {
    const { f, service, calls } = await setup();
    const api = { agents: { ref: () => ({ refresh: async () => null }) } } as unknown as PluginHandlerContext["paseo"];
    expect(await service.remove(api, "owned")).toEqual({ ok: true, folder: "gone" });
    expect(calls).toEqual([]);
    expect(existsSync(f.cwd)).toBe(true);
  });
});
