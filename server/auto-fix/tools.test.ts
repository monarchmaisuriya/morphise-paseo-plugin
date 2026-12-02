import { expect, it, vi } from "vitest";
vi.mock("@getpaseo/plugin/server", () => ({ defineAgentTool: (tool: unknown) => tool }));
import { createAgentTools } from "./tools";
import type { Watcher } from "./watcher";
import { CONSENT_METADATA_KEY } from "../../shared/auto-fix/types";
import type { WatchState } from "../../shared/auto-fix/types";

it("enable tool cannot grant initial consent and cannot target another agent", async () => {
  const enabled: string[] = [];
  const watcher = { use: async () => {}, status: async () => null, enable: async (id: string) => { enabled.push(id); return null; } } as unknown as Watcher;
  const tool = createAgentTools(watcher)[1] as unknown as { input: { safeParse(input: unknown): { success: boolean } }; execute(input: unknown, ctx: unknown): Promise<unknown> };
  const ctx = { agent: { id: "owner" }, paseo: { agents: { ref: () => ({ refresh: async () => {}, metadata: {} }) } } };
  await expect(tool.execute({}, ctx)).rejects.toThrow("panel or /autofix"); expect(enabled).toEqual([]);
  expect(tool.input.safeParse({ agentId: "outsider" }).success).toBe(false);
  ctx.paseo.agents.ref = () => ({ refresh: async () => {}, metadata: { [CONSENT_METADATA_KEY]: true } });
  await tool.execute({}, ctx); expect(enabled).toEqual(["owner"]);
});

it("an active watch cannot have its attempt counter reset by the agent enable tool", async () => {
  const enable = vi.fn();
  const state = { enabled: true, status: "paused", statusDetail: "attempt limit", attempts: { "ci_failed:test": 3 } } as unknown as WatchState;
  const watcher = { use: async () => {}, status: async () => state, enable } as unknown as Watcher;
  const tool = createAgentTools(watcher)[1] as unknown as { execute(input: unknown, ctx: unknown): Promise<{ structuredContent: WatchState }> };
  const ctx = { agent: { id: "owner" }, paseo: { agents: { ref: () => ({ refresh: async () => {}, metadata: { [CONSENT_METADATA_KEY]: true } }) } } };
  expect((await tool.execute({}, ctx)).structuredContent.attempts).toEqual({ "ci_failed:test": 3 });
  expect(enable).not.toHaveBeenCalled();
});
