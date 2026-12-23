import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { quickChatArchive } from "../../shared/quick-chat";
import { deleteOutcome, registerQuickChat } from "./register";
import { QuickChatService } from "./service";

it("blocks archive while disabled but allows restoring an owned chat", async () => {
  const handlers = new Map<string, (input: unknown, context: unknown) => Promise<unknown>>();
  const lifecycle = vi.spyOn(QuickChatService.prototype, "setArchived").mockResolvedValue({ ok: true });
  try {
    registerQuickChat({ registerSettings: () => ({ read: async () => ({ status: "ready", values: { enabled: false } }) }), handle: (contract: { name: string }, handler: (input: unknown, context: unknown) => Promise<unknown>) => handlers.set(contract.name, handler) } as unknown as PluginServerContext);
    const action = handlers.get(quickChatArchive.name)!;
    await expect(action({ agentId: "owned", archived: true }, { paseo: {} })).rejects.toThrow("Enable Quick Chat");
    expect(lifecycle).not.toHaveBeenCalled();
    await expect(action({ agentId: "owned", archived: false }, { paseo: {} })).resolves.toEqual({ ok: true });
    expect(lifecycle).toHaveBeenCalledWith({}, "owned", false);
  } finally { lifecycle.mockRestore(); }
});

it("counts a chat as deleted only when Paseo's CLI lists it as deleted", () => {
  const id = "3ca3f0a7-0b87-4880-8d19-5daecfed21f1";
  expect(deleteOutcome(id, { code: 0, stdout: JSON.stringify({ deletedCount: 1, agentIds: [id] }), stderr: "" })).toEqual({ ok: true });
  expect(deleteOutcome(id, { code: 0, stdout: JSON.stringify({ deletedCount: 0, agentIds: [] }), stderr: "Warning: Failed to delete agent 3ca3f0a: locked" })).toEqual({ ok: false, error: "Warning: Failed to delete agent 3ca3f0a: locked" });
  expect(deleteOutcome(id, { code: 0, stdout: JSON.stringify({ deletedCount: 0, agentIds: [] }), stderr: "" })).toEqual({ ok: false, error: "Paseo deleted nothing" });
  expect(deleteOutcome(id, { code: 1, stdout: JSON.stringify({ error: { code: "AGENT_NOT_FOUND", message: "No agent found matching: x" } }), stderr: "" })).toEqual({ ok: false, error: "No agent found matching: x" });
});
