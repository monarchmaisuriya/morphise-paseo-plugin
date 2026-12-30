import type { PluginServerContext } from "@getpaseo/plugin/server";
import { chatWords, matchesChatWords } from "../shared/chat-finder";
import { findHistoryTurns } from "../shared/chat-brief";
import { OPEN_ACTIVITIES_ON_FIRST_VISIT } from "../shared/activities-workspace";
import { activitiesSettings, briefChanges, briefCloseOut, briefCloseOutRun, briefDismiss, briefLines, briefLinesChanged, briefRead, briefRebuild, briefReply, briefTrashFile } from "../shared/chat-brief";
import { SWARM_MEMBER, swarmDiscard, swarmFinish, swarmRead, swarmStart } from "../shared/swarm";
import { createBriefStore, defaultBriefDeps, type BriefAgent, type BriefPaseo } from "./chat-brief";
import { createPendingPermissions } from "./pending-permissions";
import { createSwarms, createSwarmTool, swarmDir, swarmToolHook, type SwarmPaseo } from "./swarm";

/** Activities (each chat's brief) and swarms (a lead's approved split into child agents). */
export function registerActivities(server: PluginServerContext) {
  const settings = server.registerSettings(activitiesSettings);
  const helperOn = async () => { const state = await settings.read(); return state.status === "ready" && state.values.helper; };
  const store = createBriefStore(defaultBriefDeps(helperOn));
  const swarms = createSwarms({ dir: swarmDir, now: Date.now, log: (message) => console.log(`[morphise] ${message}`), changed: (leadId) => store.notify(leadId) });
  // The plugin's own API, never the one a call receives: briefs and swarms go on working after a call has returned.
  store.use(server.paseo as unknown as BriefPaseo);
  swarms.use(server.paseo as unknown as SwarmPaseo);
  const pending = createPendingPermissions(() => server.paseo);
  const asAgent = (agent: { id: string; parentAgentId: string | null; title: string | null; provider: string; background: boolean; metadata: Record<string, unknown> }): BriefAgent => agent;
  const swarmHook = swarmToolHook(createSwarmTool(swarms));
  const stops = [
    server.addHook("workspace.create.before", async ({ request }) => ({
      ...request,
      metadata: { ...request.metadata, [OPEN_ACTIVITIES_ON_FIRST_VISIT]: true },
    })),
    // Lines are given only while the helper is on, so turning it on or off changes them all.
    settings.subscribe(() => store.linesChanged()),
    server.addHook("agent.turn.before", async ({ agent }) => { await store.turnStarted(asAgent(agent)); }),
    server.addHook("agent.turn.after", async ({ agent, turnId, outcome }) => {
      await store.turnEnded(asAgent(agent), turnId, outcome.kind);
      const lead = agent.metadata[SWARM_MEMBER];
      if (typeof lead === "string" && agent.parentAgentId === lead) await swarms.memberTurnEnded(agent.id, lead, outcome.kind);
    }),
    server.addHook("agent.permission.before", async ({ agent, request }) => { pending.watch(agent.id, request.id, () => store.permissionOpened(asAgent(agent), request)); }),
    server.addHook("agent.permission.after", async ({ agent, requestId }) => { pending.settled(agent.id, requestId); await store.permissionClosed(asAgent(agent), requestId); }),
    server.addHook("agent.archive.after", async ({ agent }) => { await store.archived(agent.id); if (agent.parentAgentId) store.notify(agent.parentAgentId); const lead = agent.metadata[SWARM_MEMBER]; await swarms.archived(agent.id, agent.parentAgentId, typeof lead === "string" ? lead : null); }),
    server.addHook("agent.open.before", async (payload) => swarmHook(payload)),
  ];
  server.handle(briefRead, async ({ agentId }) => { return store.view(agentId); });
  server.handle(briefRebuild, async ({ agentId, fresh, reset }) => { return store.rebuildNow(agentId, fresh, reset); });
  server.handle(briefDismiss, async ({ agentId, itemId }) => { await store.dismiss(agentId, itemId); return { ok: true as const }; });
  server.handle(briefReply, async ({ agentId, at }) => ({ reply: await store.reply(agentId, at) }));
  server.handle(findHistoryTurns, async ({ agentId, query }) => {
    const words = chatWords(query);
    return { matches: words.length ? await store.findTurns(agentId, (text) => matchesChatWords(text, words)) : [] };
  });
  server.handle(briefTrashFile, async ({ agentId, itemId, identity }) => { await store.trashFile(agentId, itemId, identity); return { ok: true as const }; });
  server.handle(briefCloseOut, async ({ agentId }) => { return { items: await store.closeOut(agentId) }; });
  server.handle(briefCloseOutRun, async ({ agentId, itemId }) => { return store.runCloseOut(agentId, itemId); });
  server.handle(briefLines, async (_input) => { return { lines: await store.lines() }; });
  // A settled promise closes a host subscription, so these stay pending until the client leaves.
  const untilLeft = (signal: AbortSignal, stop: () => void) => new Promise<void>((resolve) => {
    const finish = () => { stop(); resolve(); };
    if (signal.aborted) finish(); else signal.addEventListener("abort", finish, { once: true });
  });
  server.handle(briefChanges, async ({ agentId }, { push, signal }) => {
    await untilLeft(signal, store.listen(agentId, () => { if (!signal.aborted) void push({ agentId }); }));
  });
  server.handle(briefLinesChanged, async (_input, { push, signal }) => {
    const again = () => { if (!signal.aborted) void push({}); };
    const stop = store.listenLines(again);
    // Changes made while the app was not connected are never sent, so every new stream starts with a read.
    again();
    await untilLeft(signal, stop);
  });
  server.handle(swarmRead, async ({ leadId }) => { return swarms.read(leadId); });
  server.handle(swarmStart, async ({ leadId }) => { return swarms.startApproved(leadId); });
  server.handle(swarmDiscard, async ({ leadId }) => swarms.discard(leadId));
  server.handle(swarmFinish, async ({ leadId }) => { return swarms.finish(leadId); });
  return Object.assign(() => { stops.forEach((stop) => stop()); pending.stop(); store.stop(); }, { swarms });
}
