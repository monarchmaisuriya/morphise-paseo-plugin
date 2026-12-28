import type { PluginServerContext } from "@getpaseo/plugin/server";
import { reusableQuestion, workspaceQuestions } from "../shared/workspace-questions";
import { hideSecrets } from "../shared/secret-text";

export function registerWorkspaceQuestions(server: PluginServerContext) {
  server.handle(workspaceQuestions, async ({ workspaceId }, { paseo }) => {
    const page = await paseo.agents.list({ filter: { workspaceId, includeArchived: true }, sort: [{ key: "updated_at", direction: "desc" }], page: { limit: 12 } });
    const questions = new Map<string, string>();
    let incomplete = page.pageInfo.hasMore;
    for (const { agent } of page.entries) {
      if (agent.workspaceId !== workspaceId || agent.labels["paseo.parent-agent-id"]) continue;
      try {
        const history = await paseo.agents.ref(agent.id).timeline.refetch({ direction: "tail", limit: 120 });
        if (history.error) { incomplete = true; continue; }
        incomplete ||= history.hasOlder;
        for (const { item } of [...history.entries].reverse()) {
          const question = item.type === "user_message" ? reusableQuestion(hideSecrets(item.text)) : null;
          if (question && !questions.has(question.normalize("NFKC").toLowerCase())) questions.set(question.normalize("NFKC").toLowerCase(), question);
          if (questions.size >= 12) break;
        }
      } catch { incomplete = true; }
      if (questions.size >= 12) break;
    }
    return { questions: [...questions.values()], incomplete };
  });
}
