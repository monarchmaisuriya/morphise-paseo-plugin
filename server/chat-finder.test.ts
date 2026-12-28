import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { findChatMessages } from "../shared/chat-finder";
import { registerChatFinder } from "./chat-finder";

it("matches all normalized words, gates replies, and reports the history limit", async () => {
  const handlers = new Map<unknown, (input: unknown, context: unknown) => Promise<unknown>>();
  registerChatFinder({ handle: (contract: unknown, handler: never) => handlers.set(contract, handler) } as unknown as PluginServerContext);
  const refetch = vi.fn(async () => ({ hasOlder: true, entries: [
    { seqStart: 1, item: { type: "user_message", text: "Fix Ａlpha today" } },
    { seqStart: 2, item: { type: "assistant_message", text: "Alpha fix is done" } },
    { seqStart: 3, item: { type: "tool_call", text: "Alpha fix" } },
  ] }));
  const context = { paseo: { agents: { ref: () => ({ timeline: { refetch } }) } } };
  const run = handlers.get(findChatMessages)!;
  const input = { agentId: "chat", query: "ALPHA fix", allChats: false, includeReplies: false };
  expect(await run(input, context)).toMatchObject({ limited: true, chatsRead: 1, hits: [{ seq: 1, after: "Alpha fix is done" }] });
  expect(await run({ ...input, includeReplies: true }, context)).toMatchObject({ hits: [{ seq: 2 }, { seq: 1 }] });
  expect(await run({ ...input, allChats: true, query: " " }, context)).toEqual({ hits: [], chatsRead: 0, failed: 0, limited: false });
  expect(refetch).toHaveBeenCalledTimes(2);
});
