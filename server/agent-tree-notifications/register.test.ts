import { describe, expect, it, vi } from "vitest";
import { registerAgentTreeNotifications } from "./register";

// A server with a settings store the test controls, hooks it can fire, and a notification sink that records sends.
function fakeServer(enabled: boolean) {
  const hooks = new Map<string, (input: unknown, context: unknown) => Promise<void>>();
  const listeners = new Set<(state: unknown) => void>();
  let state = { status: "ready" as const, values: { enabled } };
  const sent: unknown[] = [];
  const agent = { id: "parent", workspaceId: "w", title: "Parent", labels: {}, archivedAt: null, background: false, status: "idle", updatedAt: null, activeTurn: null };
  const paseo = {
    agents: {
      list: async () => ({ entries: [{ agent }], pageInfo: { nextCursor: null } }),
      ref: () => ({ timeline: { refetch: async () => ({ entries: [{ turnId: "t1", timestamp: new Date().toISOString(), item: { type: "assistant_message", text: "Done." } }] }) } }),
    },
    workspaces: { ref: () => ({ refresh: async () => ({ title: "Workspace", name: "w" }) }) },
  };
  const server = {
    registerSettings: () => ({ read: async () => state, subscribe: (listener: (state: unknown) => void) => { listeners.add(listener); return () => listeners.delete(listener); } }),
    addHook: (name: string, handler: (input: unknown, context: unknown) => Promise<void>) => { hooks.set(name, handler); return () => hooks.delete(name); },
    notifications: { send: async (input: unknown) => { sent.push(input); return { status: "sent" }; } },
  };
  const finish = () => hooks.get("agent.turn.after")!({ agent: { id: "parent", parentAgentId: null, title: "Parent", background: false }, turnId: "t1", outcome: { kind: "completed" } }, { paseo });
  const set = (on: boolean) => { state = { status: "ready", values: { enabled: on } }; for (const listener of listeners) listener(state); };
  return { server: server as never, sent, finish, set, hooks };
}

describe("agent tree notifications setting", () => {
  it("sends nothing while off, notifies once a finished agent settles when on, and stops again when turned off", async () => {
    vi.useFakeTimers();
    try {
      const fake = fakeServer(false);
      const stop = registerAgentTreeNotifications(fake.server);
      await vi.advanceTimersByTimeAsync(0);
      await fake.finish();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(fake.sent).toEqual([]);

      fake.set(true);
      await vi.advanceTimersByTimeAsync(0);
      await fake.finish();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(fake.sent).toHaveLength(1);
      expect(fake.sent[0]).toMatchObject({ title: "Workspace" });

      fake.set(false);
      await fake.finish();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(fake.sent).toHaveLength(1);

      stop();
      expect(fake.hooks.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
