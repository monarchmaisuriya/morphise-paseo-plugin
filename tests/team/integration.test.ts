import { expect, it } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerActivities } from "../../server/activities.register";
import { swarmStart } from "../../shared/swarm";
import { MORPHISE_AGENT_TOOLS } from "../../shared/tool-policy";
import { startNewSwarmRpc, startSwarmRpc } from "../../shared/team/control";
import { SWARM_SETTINGS_SCHEMA } from "../../shared/team/settings";
import registerTeam from "../../server/team/index.server";
import { COORDINATOR, newMember, Swarm } from "../../server/team/store";
import { ID_KEY, NAME_KEY } from "../../shared/team/identity";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import { asCall } from "../../server/test-scoped-paseo";

it("registers distinct team and approved-split endpoints on the same host", () => {
  const names = new Set<string>();
  const server = {
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }), subscribe: () => () => {} }),
    addHook: () => () => {},
    handle: ({ name }: { name: string }) => {
      expect(names.has(name), name).toBe(false);
      names.add(name);
      return () => names.delete(name);
    },
  } as unknown as PluginServerContext;
  const off = registerActivities(server);
  const stop = registerTeam(server, off.swarms);
  try {
    expect(names.has("swarm.start")).toBe(true);
    expect(names.has("team.start")).toBe(true);
    expect(swarmStart.input.safeParse({ leadId: "lead", ownWorktrees: true }).success).toBe(true);
    expect(startSwarmRpc.input.safeParse({ leadId: "lead", ownWorktrees: true }).success).toBe(false);
    expect(SWARM_SETTINGS_SCHEMA.parse({})).toMatchObject({ externalHistory: false, mixedProviders: false });
  } finally {
    stop();
    off();
  }
});

it("rejects empty commands and workspace IDs before starting a team", () => {
  expect(startSwarmRpc.input.safeParse({ agentId: "a", task: "   " }).success).toBe(false);
  expect(startNewSwarmRpc.input.safeParse({ workspaceId: " ", task: "work", metadata: {}, config: { provider: "p" } }).success).toBe(false);
});

it("reports disabled team tools in Morphise's provider policy", () => {
  expect(MORPHISE_AGENT_TOOLS).toEqual(expect.arrayContaining(["paseo_swarm", "paseo_swarm_status", "paseo_swarm_post_message", "paseo_swarm_read_board"]));
});

it("injects exact role tools and applies disabled policies at the real opening hook", async () => {
  const root = await mkdtemp(join(tmpdir(), "swarm-role-hook-"));
  vi.stubEnv("PASEO_HOME", root);
  vi.resetModules();
  const { DATA_ROOT } = await import("../../server/team/store");
  const { default: register } = await import("../../server/team/index.server");
  const swarm = Swarm.create("lead", newMember({ conversation_id: "lead", role: "coordinator", model: "opencode/test" }), DATA_ROOT);
  swarm.members.reader = newMember({ conversation_id: "worker", role: "worker", model: "opencode/test" });
  swarm.saveMembers();
  const hooks = new Map<string, any>();
  const server = { registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }), handle: () => () => {}, addHook: (name: string, hook: any) => { hooks.set(name, hook); return () => {}; } } as unknown as PluginServerContext;
  const off = register(server, {} as never);
  const paseo = { agents: { ref: (id: string) => ({ refresh: async () => ({ agent: { id, status: "idle" } }) }) } };
  const open = (worker: boolean, disabledTools: string[] = []) => hooks.get("agent.open.before")({ request: { agentId: worker ? "worker" : "lead", metadata: { [ID_KEY]: "lead", [NAME_KEY]: worker ? "reader" : COORDINATOR }, purpose: "interactive", tools: [], capabilities: { tools: true, appendSystemPrompt: true, disabledTools } } }, { paseo });
  try {
    expect((await open(false)).tools.map((tool: any) => tool.name)).toEqual(["paseo_swarm", "paseo_swarm_post_message", "paseo_swarm_read_board"]);
    expect((await open(true)).tools.map((tool: any) => tool.name)).toEqual(["paseo_swarm_status", "paseo_swarm_post_message", "paseo_swarm_read_board"]);
    expect(await open(false, ["paseo_swarm"])).toBeUndefined();
    expect(await open(true, ["paseo_swarm_status"])).toBeUndefined();
    expect((await open(true, ["paseo_swarm"])).tools[0].name).toBe("paseo_swarm_status");
    expect((await open(false, ["paseo_swarm_status"])).tools[0].name).toBe("paseo_swarm");
    expect(await open(false, ["paseo_swarm_read_board"])).toBeUndefined();
    expect(await open(true, ["paseo_swarm_read_board"])).toBeUndefined();
    swarm.info.status = "stopped";
    swarm.saveInfo();
    // Use a fresh plugin runtime, as after a plugin update, with the metadata already cleared.
    off();
    const stopAgain = register(server, {} as never);
    try {
      const request = { agentId: "lead", metadata: {}, purpose: "interactive", tools: [], appendSystemPrompt: ["Keep user instructions"], capabilities: { tools: true, appendSystemPrompt: true, disabledTools: [] } };
      const stopped = await hooks.get("agent.open.before")({ request }, { paseo });
      expect(stopped.tools.map((tool: any) => tool.name)).toEqual(["paseo_swarm"]);
      expect(stopped.appendSystemPrompt[0]).toBe("Keep user instructions");
      expect(stopped.appendSystemPrompt[1]).toContain("coordinator-only and delegation-only instructions no longer apply");
      const result = await stopped.tools[0].execute({ action: "status" }, { agent: { id: "lead", metadata: {} }, paseo });
      expect(JSON.parse(result.text).state).toBe("stopped");
      const blocked = await hooks.get("agent.open.before")({ request: { ...request, capabilities: { ...request.capabilities, disabledTools: ["paseo_swarm"] } } }, { paseo });
      expect(blocked.tools).toEqual([]);
      expect(blocked.appendSystemPrompt[1]).toContain("ordinary chat");
      const messageOnly = await hooks.get("agent.open.before")({ request: { ...request, capabilities: { ...request.capabilities, appendSystemPrompt: false } } }, { paseo });
      expect(messageOnly.appendSystemPrompt).toEqual(["Keep user instructions"]);
      expect(messageOnly.tools[0].description).toContain("Read status before each new request");
      expect(messageOnly.tools[0].description).toContain("stopped result ends only Morphise's");
      expect(await open(true)).toBeUndefined();
      expect(await hooks.get("agent.open.before")({ request: { ...request, agentId: "copy", metadata: { [ID_KEY]: "lead", [NAME_KEY]: COORDINATOR } } }, { paseo })).toBeUndefined();
    } finally { stopAgain(); }
  } finally {
    off(); vi.unstubAllEnvs(); vi.resetModules();
    await rm(root, { recursive: true, force: true });
  }
});

it("unwinds partial team registration and leaves the rest of Morphise available", async () => {
  const { optionalTeam } = await import("../../shared/team/register");
  const { vi } = await import("vitest");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let start: (() => Promise<void>) | undefined;
  const host = {
    registerSettings: () => ({}),
    handle: ({ name }: { name: string }, handler: (...args: unknown[]) => Promise<void>) => {
      if (name === "team.start") start = () => handler({ agentId: "lead", task: "test" }, { paseo: {} });
    },
    addHook: () => { throw new Error("hook unavailable"); },
  } as unknown as PluginServerContext;
  try {
    const stop = optionalTeam(() => registerTeam(host, { launchTeam: async () => { throw new Error("unexpected start"); } }));
    expect(log).toHaveBeenCalledWith("[morphise] Swarm team unavailable", expect.objectContaining({ message: "hook unavailable" }));
    await expect(start!()).rejects.toThrow("Team runtime is closed.");
    stop();
  } finally {
    log.mockRestore();
  }
});

it("the real board handler keeps busy approvals and consumes an exact approval before dispatch", async () => {
  const { vi } = await import("vitest");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "morphise-board-approval-"));
  vi.stubEnv("PASEO_HOME", dir);
  vi.resetModules();
  const { default: contribute } = await import("../../server/team/index.server");
  const { createSwarms } = await import("../../server/swarm");
  const swarms = createSwarms({ dir: () => dir, now: Date.now, log: () => {}, changed: () => {} });
  const handlers = new Map<string, (...args: any[]) => Promise<unknown>>();
  const host = {
    registerSettings: () => ({ read: async () => ({ status: "ready", values: {} }) }),
    handle: ({ name }: { name: string }, fn: any) => handlers.set(name, fn),
    addHook: (name: string, fn: any) => { handlers.set(name, fn); return () => handlers.delete(name); },
  } as unknown as PluginServerContext;
  const off = contribute(host, swarms);
  try {
    const agent = { id: "testlead", provider: "claude", model: "opus", currentModeId: "auto", cwd: dir, status: "idle", metadata: {}, options: { auto_accept: false } };
    const sends: string[] = [];
    const handle = {
      id: agent.id,
      refresh: async () => ({ agent }),
      setMetadata: async (patch: object) => Object.assign(agent.metadata, patch),
      reload: async () => handlers.get("agent.open.before")!({ request: { agentId: agent.id, metadata: agent.metadata, purpose: "interactive", tools: [], capabilities: { tools: true, disabledTools: [], appendSystemPrompt: true } } }, { paseo }),
      send: async (text: string) => {
        expect((await swarms.read(agent.id))?.status).toBe("discarded");
        sends.push(text);
      },
    };
    const paseo = { agents: { ref: () => handle } };
    Object.assign(host, { paseo });
    swarms.use(paseo as never);
    const approval = await swarms.propose(agent.id, { summary: "Release", parts: ["Server", "Client"].map(title => ({ title, goal: "Review", files: [title], done: "Verified" })) });
    const start = () => asCall(paseo, (context) => handlers.get("swarm.start-board")!(approval, context));
    agent.status = "running";
    await expect(start()).rejects.toThrow(/busy/);
    agent.status = "idle";
    agent.options.auto_accept = true;
    await expect(start()).rejects.toThrow(/permissions changed/);
    agent.options.auto_accept = false;
    expect(await swarms.read(agent.id)).toEqual(approval);
    const race = await Promise.allSettled([start(), asCall(paseo, (context) => handlers.get("team.start")!({ agentId: agent.id, task: "competing" }, context))]);
    expect(race.map(result => result.status)).toEqual(["fulfilled", "rejected"]);
    expect(sends).toHaveLength(1);
    expect(sends[0]).toContain("Verified");
    await expect(start()).rejects.toThrow(/already used/);
  } finally {
    off();
    vi.unstubAllEnvs();
    vi.resetModules();
    await rm(dir, { recursive: true, force: true });
  }
});
