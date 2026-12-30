import { randomUUID } from "node:crypto";
import { defineAgentTool, type AgentToolContext, type PluginServerContext, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { STEPS_UPDATE_TOOL, STEPS_PUBLICATION_KIND, readPublishedSteps, readStepsSupport, stepsUpdateInput, stepsPublication, type StepsSupport } from "../shared/step-publication";
import { readSteps } from "../shared/steps";
import { activeProfile, type ProfileDocument } from "../shared/document";
import { promptText } from "../shared/chat-brief";
import { readBack, turnRead } from "../shared/timeline-back";
import { hideSecrets } from "../shared/secret-text";
import { GOAL_KEY } from "../shared/team/goal";
import { TITLE_HELPER } from "./titles";
import type { SettingsState } from "./settings-watch";

interface ProfileReader { read(): Promise<SettingsState<ProfileDocument>> }
export const STEPS_INSTRUCTION = "For multi-step work, keep the user's Steps updated with morphise_steps_update. Read at the start of each request and after any request-changed rejection. Read returns the current request_id, latest recorded steps and steps_source. If needs_reconciliation is true, reconcile that list before starting another: explicitly publish the revised full list under the current request_id, retaining unfinished work and finishing or cancelling prior tasks only with evidence. Do not leave completed work reported in progress. Publish at each milestone and before your final reply, including when the work ends in a preview or decision. Never mark blocked work completed. Use pending/in_progress/completed/cancelled; [] explicitly clears the current list. Keep one list, not a separate native plan. Short replies need no new list, but still reconcile prior work when relevant.";

const excluded = (agent: { background: boolean; metadata: Readonly<Record<string, unknown>> }) => agent.background || agent.metadata[TITLE_HELPER] === true || agent.metadata["morphise.briefHelper"] === true || typeof agent.metadata[GOAL_KEY] === "string";

export function createStepsPublication(profile: ProfileReader) {
  const support = new Map<string, StepsSupport>();
  const updates = new Map<string, Promise<unknown>>();
  const enabled = async () => { const state = await profile.read(); return state.status === "ready" && activeProfile(state.values).sidebar.view.stepsCard !== false; };
  const source = async (context: AgentToolContext) => {
    context.signal.throwIfAborted();
    if (excluded(context.agent) || !(await enabled())) throw new Error("Steps publication is unavailable for this session.");
    if (support.get(context.agent.id)?.status !== "available") throw new Error("Steps tool delivery is unconfirmed. Reopen the session normally before publishing.");
    const handle = context.paseo.agents.ref(context.agent.id);
    const found = await handle.refresh();
    const turnId = found?.agent.activeTurn?.turnId;
    if (!found || found.agent.provider !== context.agent.provider || !turnId) throw new Error("No matching active provider turn. Do not publish stale steps.");
    const isRequest = (entry: { turnId?: string | null; item: unknown }) => entry.turnId === turnId && promptText(entry.item) !== null;
    // A long turn's request is further back than one page.
    const page = await readBack(handle.timeline, (entries) => entries.some(isRequest) || turnRead(entries, turnId));
    if (page.gap || page.staleCursor) throw new Error("Steps history is incomplete. Read Steps again; no task list was changed.");
    const entry = [...page.entries].reverse().find(isRequest);
    if (!entry) throw new Error("Current request is not available. No steps were changed.");
    const item = entry.item as { messageId?: string; callId?: string };
    const requestId = item.messageId || item.callId;
    if (!requestId) throw new Error("Current request has no stable identity. No steps were changed.");
    let history: Omit<typeof page, "agent"> = page;
    let latest = [...history.entries].reverse().find(row => readSteps(row.item) !== null);
    while (!latest && history.hasOlder) {
      const cursor = history.startCursor;
      if (!cursor) throw new Error("Steps history is incomplete. No task list was changed.");
      history = await handle.timeline.refetch({ direction: "before", cursor, limit: 200, wholeTurns: true });
      if (history.gap || history.staleCursor || (history.hasOlder && (!history.startCursor || history.startCursor.epoch !== cursor.epoch || history.startCursor.seq >= cursor.seq))) throw new Error("Steps history changed while reading. Read Steps again; no task list was changed.");
      latest = [...history.entries].reverse().find(row => readSteps(row.item) !== null);
    }
    return { handle, requestId, turnId, data: { requestId, requestAt: entry.timestamp ?? null, request: hideSecrets(promptText(entry.item) ?? "").slice(0, 1200), turnId }, latest };
  };
  const tool = defineAgentTool({
    name: STEPS_UPDATE_TOOL,
    title: "Update Steps",
    description: STEPS_INSTRUCTION + " Writes only your own chat. Updates require the current request token; older tokens are rejected. Whole-list replacement, maximum 100 tasks of 1000 characters.",
    input: stepsUpdateInput,
    async execute(raw, context) {
      const input = stepsUpdateInput.parse(raw);
      const next = (updates.get(context.agent.id) ?? Promise.resolve()).catch(() => undefined).then(async () => {
        const current = await source(context);
        const saved = readPublishedSteps(current.latest?.item);
        if (input.action === "read") {
          const result = { request_id: current.requestId, request: current.data.request, steps: readSteps(current.latest?.item), steps_source: saved?.source ?? null, needs_reconciliation: !!saved?.steps.length && saved.source.requestId !== current.requestId };
          return { text: JSON.stringify(result), structuredContent: result };
        }
        if (input.request_id !== current.requestId) {
          throw new Error("The request changed. Read Steps to recover the latest saved list, reconcile its actual progress, and publish the full list with the current request_id. No update was published.");
        }
        const payload = stepsPublication.parse({ steps: input.steps, source: current.data });
        context.signal.throwIfAborted();
        await current.handle.timeline.append({ type: "plugin", id: `steps:${randomUUID()}`, kind: STEPS_PUBLICATION_KIND, version: 1, data: payload });
        return { text: payload.steps.length ? `Recorded ${payload.steps.length} steps for this request.` : "Cleared the task list for this request.", structuredContent: { request_id: current.requestId, count: payload.steps.length } };
      });
      updates.set(context.agent.id, next);
      try { return await next; }
      finally { if (updates.get(context.agent.id) === next) updates.delete(context.agent.id); }
    },
  });
  return {
    tool,
    async open({ request }: { request: PluginSessionOpenRequest }) {
      if (request.purpose !== "interactive") return;
      let reason = "";
      if (excluded(request)) reason = request.metadata[GOAL_KEY] ? "This goal uses Swarm Work instead of a second task list." : "Background and helper sessions do not publish Steps.";
      else {
        try { if (!(await enabled())) reason = "Steps is disabled or its settings are unavailable."; }
        catch { reason = "Steps settings could not be read. The session can still run; Steps updates are unavailable."; }
      }
      if (!reason && !request.capabilities?.tools) reason = "This provider session does not accept Paseo plugin tools.";
      if (!reason && request.capabilities.disabledTools.includes(STEPS_UPDATE_TOOL)) reason = "Steps updates are blocked by this provider's tool policy.";
      support.delete(request.agentId);
      if (support.size >= 2000) support.delete(support.keys().next().value!);
      support.set(request.agentId, { status: reason ? "unavailable" : "available", reason });
      if (reason) return;
      return { ...request, tools: [...request.tools, tool], ...(request.capabilities.appendSystemPrompt ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), STEPS_INSTRUCTION] } : {}) };
    },
    register(server: PluginServerContext) {
      server.handle(readStepsSupport, ({ agentId }) => support.get(agentId) ?? { status: "unknown" as const, reason: "Steps support will be checked when this session next opens." });
      const stopArchive = server.addHook("agent.archive.after", async ({ agent }) => { support.delete(agent.id); });
      return () => { stopArchive(); support.clear(); };
    },
  };
}
