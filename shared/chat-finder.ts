import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const chatWords = (query: string) => query.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean);

export function matchesChatWords(text: string, words: readonly string[]) {
  const normalized = text.normalize("NFKC").toLowerCase();
  return words.every((word) => normalized.includes(word));
}

export const findChatMessages = defineRpc({ name: "chat-finder.find", input: z.object({
  agentId: z.string().min(1).max(200), query: z.string().max(200), allChats: z.boolean(), includeReplies: z.boolean(),
}), output: z.object({
  chatsRead: z.number(), failed: z.number(), limited: z.boolean(),
  hits: z.array(z.object({ agentId: z.string(), chat: z.string(), seq: z.number(), role: z.enum(["user", "assistant"]), text: z.string(), before: z.string().nullable(), after: z.string().nullable() })),
}) });

export const listWorkspaceSessions = defineRpc({ name: "chat-finder.sessions", input: z.object({ workspaceId: z.string().min(1).max(200) }), output: z.object({
  sessions: z.array(z.object({ id: z.string(), title: z.string().nullable(), status: z.string(), archived: z.boolean() })), limited: z.boolean(),
}) });
