import { afterEach, expect, test, vi } from "vitest";
import type { PluginClientContext } from "@getpaseo/plugin/client";

vi.mock("@getpaseo/plugin/client", () => ({ defineTranslations: () => ({ message: (key: string, args: unknown) => ({ key, args }) }), useTranslation: () => ({ locale: "en", t: (key: string) => key }) }));
vi.mock("@getpaseo/plugin/client/ui", () => ({ WorkspaceRowBadge: () => null }));

afterEach(() => { vi.useRealTimers(); vi.resetModules(); });

test("goal chrome updates outcome-only menus and invalidates accepted progress on transport failure", async () => {
  vi.useFakeTimers();
  const { startSwarmChromeController, getAgentSwarmStatus, getWorkspaceSwarmAggregate } = await import("../../client/team/chrome");
  const headers: any[] = [], pills = new Map<string, any>();
  let accepted = false, disconnected = false;
  const client = {
    paseo: { agents: { list: async () => ({ entries: ["a", "b"].map(id => ({ agent: { id, workspaceId: "w", provider: "dummy", status: "idle", title: id } })), subscription: { subscribe: () => () => {}, release: async () => {} } }) } },
    rpc: async () => {
      if (disconnected) throw new Error("Host disconnected");
      return { byAgentId: Object.fromEntries(["a", "b"].map(id => [id, { hasSwarm: true, swarmId: id, state: "running", title: id, activeCount: 0, waitingCount: 0, killedCount: 0, attentionCount: 0, head: 1, member: "coordinator", backend: "goal", outcome: accepted ? "accepted" : "working", acceptedTasks: 1, totalTasks: 1 }])) };
    },
    addHeaderButton: ({ button }: any) => { headers.push(button); return { update: (next: any) => headers.push(next), remove: () => {} }; },
    addComposerPill: ({ agentId, button }: any) => { pills.set(agentId, button); return { update: (next: any) => pills.set(agentId, next), remove: () => {} }; },
  } as unknown as PluginClientContext;
  const stop = startSwarmChromeController(client);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(headers.at(-1).behavior.items[0].title).toContain("Working");
    accepted = true;
    await vi.advanceTimersByTimeAsync(4000);
    expect(headers.at(-1).behavior.items[0].title).toContain("Complete");
    expect(getAgentSwarmStatus("a")?.outcome).toBe("accepted");
    disconnected = true;
    await vi.advanceTimersByTimeAsync(4000);
    expect(headers.at(-1).behavior.items[0].title).toContain("Status unknown");
    expect(JSON.stringify(pills.get("a"))).not.toContain("accepted");
    expect(getAgentSwarmStatus("a")).toMatchObject({ outcome: "unknown", error: "Host disconnected" });
    expect(getWorkspaceSwarmAggregate("w")?.attentionCount).toBe(2);
    disconnected = false;
    await vi.advanceTimersByTimeAsync(4000);
    expect(headers.at(-1).behavior.items[0].title).toContain("Complete");
  } finally { stop(); }
});
