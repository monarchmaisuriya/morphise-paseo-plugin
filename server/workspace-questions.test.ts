import { it, expect, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { registerWorkspaceQuestions } from "./workspace-questions";

it("suggests unique user questions from this workspace, including archived chats", async () => {
  let handler!: (input: unknown, context: unknown) => Promise<unknown>;
  registerWorkspaceQuestions({ handle: (_: unknown, fn: typeof handler) => { handler = fn; } } as unknown as PluginServerContext);
  const ref = vi.fn(() => ({ timeline: { refetch: async () => ({ hasOlder: true, entries: [
    { item: { type: "user_message", text: "What changed?" } },
    { item: { type: "user_message", text: "WHAT CHANGED?" } },
    { item: { type: "assistant_message", text: "May I proceed?" } },
  ] }) } }));
  const list = vi.fn(async () => ({ pageInfo: { hasMore: false }, entries: [
    { agent: { id: "old", workspaceId: "w1", archivedAt: "2026-12-01", labels: {} } },
    { agent: { id: "other", workspaceId: "w2", labels: {} } },
    { agent: { id: "child", workspaceId: "w1", labels: { "paseo.parent-agent-id": "old" } } },
  ] }));
  expect(await handler({ workspaceId: "w1" }, { paseo: { agents: { list, ref } } })).toEqual({ questions: ["WHAT CHANGED?"], incomplete: true });
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ filter: { workspaceId: "w1", includeArchived: true } }));
  expect(ref).toHaveBeenCalledExactlyOnceWith("old");
});
