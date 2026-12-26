import { expect, it } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerActivities } from "../../server/activities.register";
import { swarmStart } from "../../shared/swarm";
import { MORPHISE_AGENT_TOOLS } from "../../shared/tool-policy";
import { startNewSwarmRpc, startSwarmRpc } from "../../shared/team/control";
import { SWARM_SETTINGS_SCHEMA } from "../../shared/team/settings";
import registerTeam from "../../server/team/index.server";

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
  const stop = registerTeam(server);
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
  expect(MORPHISE_AGENT_TOOLS).toEqual(expect.arrayContaining(["paseo_swarm", "paseo_swarm_post_message", "paseo_swarm_read_board"]));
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
    const stop = optionalTeam(() => registerTeam(host));
    expect(log).toHaveBeenCalledWith("[morphise] Swarm team unavailable", expect.objectContaining({ message: "hook unavailable" }));
    await expect(start!()).rejects.toThrow("Team runtime is closed.");
    stop();
  } finally {
    log.mockRestore();
  }
});
