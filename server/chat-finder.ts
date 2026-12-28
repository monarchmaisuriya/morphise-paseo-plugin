import type { PluginServerContext } from "@getpaseo/plugin/server";
import { chatWords, findChatMessages, listWorkspaceSessions, matchesChatWords } from "../shared/chat-finder";
import { hideSecrets } from "../shared/secret-text";

export function registerChatFinder(server: PluginServerContext) {
  server.handle(listWorkspaceSessions, async ({ workspaceId }, { paseo }) => {
    const page = await paseo.agents.list({ filter: { workspaceId, includeArchived: true }, sort: [{ key: "updated_at", direction: "desc" }], page: { limit: 200 } });
    const sessions = page.entries.filter(({ agent }) => agent.workspaceId === workspaceId && !agent.labels["paseo.parent-agent-id"]).map(({ agent }) => ({ id: agent.id, title: agent.title ? hideSecrets(agent.title) : null, status: agent.status, archived: !!agent.archivedAt }));
    return { sessions, limited: page.pageInfo.hasMore };
  });
  server.handle(findChatMessages, async ({ agentId, query, allChats, includeReplies }, { paseo }) => {
    const words = chatWords(query);
    if (allChats && !words.length) return { hits: [], chatsRead: 0, failed: 0, limited: false };
    const list = allChats ? await paseo.agents.list({ filter: { includeArchived: false }, sort: [{ key: "updated_at", direction: "desc" }], page: { limit: 40 } }) : null;
    const chats = list ? list.entries.filter(({ agent }) => !agent.labels["paseo.parent-agent-id"]).map(({ agent, project }) => ({ id: agent.id, chat: hideSecrets([project?.projectName, agent.title].filter(Boolean).join(" · ")) || "Untitled chat" })) : [{ id: agentId, chat: "This chat" }];
    let limited = list?.pageInfo.hasMore ?? false;
    let failed = 0, chatsRead = 0;
    const hits = [];
    const started = Date.now();
    for (const chat of chats) {
      if (hits.length === 50 || Date.now() - started > 10000) { limited = true; break; }
      try {
        const page = await paseo.agents.ref(chat.id).timeline.refetch({ direction: "tail", limit: 200 });
        if (page.error) throw new Error(page.error);
        limited ||= page.hasOlder;
        chatsRead++;
        const messages = page.entries.flatMap(({ item, seqStart }) => {
          if (item.type !== "user_message" && item.type !== "assistant_message") return [];
          const text = hideSecrets(item.text).trim();
          return text ? [{ text, seq: seqStart, role: item.type === "user_message" ? "user" as const : "assistant" as const }] : [];
        });
        for (let index = messages.length - 1; index >= 0; index--) {
          const item = messages[index]!;
          if ((!includeReplies && item.role !== "user") || !matchesChatWords(item.text, words)) continue;
          if (hits.length === 50) { limited = true; break; }
          hits.push({ agentId: chat.id, chat: chat.chat, seq: item.seq, role: item.role, text: item.text.slice(0, 16000), before: messages[index - 1]?.text.slice(0, 2000) ?? null, after: messages[index + 1]?.text.slice(0, 2000) ?? null });
        }
      } catch (error) {
        if (!allChats) throw error;
        failed++;
      }
    }
    return { hits, chatsRead, failed, limited };
  });
}
