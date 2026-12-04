// Ported from Knock (PengDeng-Cyber/paseo-knock, MIT, commit ecd7089f90779c55bce376e8b3b36450b3916810, see NOTICE.md): index.server.ts
import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import { agentTreeNotificationSettings } from "../../shared/agent-tree-notifications";
import { AGENT_LIST_PAGE_SIZE, createSmartNotifier, type OrchestrationReader } from "./notifier";

/**
 * Agent tree notifications: one notification when an agent and its same-host subagents are done or stuck, none while
 * subagents still work. Runs only while its host setting is on; turning it off drops every timer it holds.
 */
export function registerAgentTreeNotifications(server: PluginServerContext) {
  const settings = server.registerSettings(agentTreeNotificationSettings);
  let hookContext: PluginHookContext | null = null;
  const context = () => {
    if (!hookContext) throw new Error("Paseo hook context is not available");
    return hookContext;
  };
  const reader: OrchestrationReader = {
    async listActiveAgents(cursor) {
      const result = await context().paseo.agents.list({ scope: "active", includeBackground: true, page: { limit: AGENT_LIST_PAGE_SIZE, ...(cursor ? { cursor } : {}) } });
      return {
        agents: result.entries.map(({ agent }) => ({ id: agent.id, workspaceId: agent.workspaceId ?? null, title: agent.title, labels: agent.labels, archivedAt: agent.archivedAt ?? null, background: agent.background ?? false, status: agent.status, updatedAt: agent.updatedAt ?? null, activeTurn: agent.activeTurn ?? null })),
        nextCursor: result.pageInfo.nextCursor,
      };
    },
    async readTimelineTail(agentId) {
      const result = await context().paseo.agents.ref(agentId).timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
      if (result.error) return null;
      return result.entries.map((entry) => ({
        turnId: entry.turnId ?? null,
        timestamp: entry.timestamp ?? null,
        item: {
          type: entry.item.type,
          ...("text" in entry.item && typeof entry.item.text === "string" ? { text: entry.item.text } : {}),
          ...(entry.item.type === "tool_call" ? { status: entry.item.status, callId: entry.item.callId } : {}),
        },
      }));
    },
    async readWorkspaceTitle(workspaceId) {
      const workspace = await context().paseo.workspaces.ref(workspaceId).refresh();
      return workspace?.title?.trim() || workspace?.name?.trim() || null;
    },
  };
  const make = () => createSmartNotifier({ reader, notifications: { send: (input) => server.notifications.send(input) }, logger: (message) => console.log(`[morphise] agent tree notifications: ${message}`) });
  let notifier: ReturnType<typeof createSmartNotifier> | null = null;
  let enabled = false;
  const apply = (on: boolean) => {
    if (on === enabled) return;
    enabled = on;
    if (on) notifier = make();
    else { notifier?.cleanup(); notifier = null; }
  };
  const follow = (state: Awaited<ReturnType<typeof settings.read>>) => apply(state.status === "ready" && state.values.enabled);
  void settings.read().then(follow, (error: unknown) => console.warn("[morphise] agent tree notifications: settings unreadable, staying off", error));
  const stopWatching = settings.subscribe(follow);
  const hooks = [
    server.addHook("agent.turn.before", async ({ agent, turnId }, hook) => { hookContext = hook; notifier?.onTurnBefore({ agent, turnId }); }),
    server.addHook("agent.turn.after", async ({ agent, turnId, outcome }, hook) => { hookContext = hook; notifier?.onTurnAfter({ agent, turnId, outcome }); }),
    server.addHook("agent.close.after", async ({ agent }, hook) => { hookContext = hook; notifier?.onCloseAfter({ agent }); }),
    server.addHook("agent.archive.after", async ({ agent }, hook) => { hookContext = hook; notifier?.onArchiveAfter({ agent }); }),
  ];
  return () => {
    for (const dispose of hooks) dispose();
    stopWatching();
    apply(false);
  };
}
