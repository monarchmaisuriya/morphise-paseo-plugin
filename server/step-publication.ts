import { randomUUID } from "node:crypto";
import { defineAgentTool, type AgentToolContext, type PluginServerContext, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { STEPS_UPDATE_TOOL, STEPS_PUBLICATION_KIND, readStepsSupport, stepsUpdateInput, stepsPublication, type StepsSupport } from "../shared/step-publication";
import { activeProfile, type ProfileDocument } from "../shared/document";
import { promptText } from "../shared/chat-brief";
import { hideSecrets } from "../shared/secret-text";
import { GOAL_KEY } from "../shared/team/goal";
import { TITLE_HELPER } from "./titles";
import type { SettingsState } from "./settings-watch";

interface ProfileReader { read(): Promise<SettingsState<ProfileDocument>> }
export const STEPS_INSTRUCTION = "For multi-step work, keep the user's Steps updated with morphise_steps_update. First call action:read to get the current request_id and existing recorded steps. Then call action:update with that request_id and the complete steps list (text and pending/in_progress/completed/cancelled). Update as work advances; [] explicitly clears. Re-read after a new request or provider switch. Use this one list instead of a separate native planning list. Do not invent completion evidence or mark blocked work completed. Short replies need no task list.";

const excluded = (agent: { background: boolean; metadata: Readonly<Record<string, unknown>> }) => agent.background || agent.metadata[TITLE_HELPER] === true || agent.metadata["morphise.briefHelper"] === true || typeof agent.metadata[GOAL_KEY] === "string";

export function createStepsPublication(profile: ProfileReader) {
  const support = new Map<string, StepsSupport>();
  const enabled = async () => { const state = await profile.read(); return state.status === "ready" && activeProfile(state.values).sidebar.view.stepsCard !== false; };
  const source = async (context: AgentToolContext) => {
    context.signal.throwIfAborted();
    if (excluded(context.agent) || !(await enabled())) throw new Error("Steps publication is unavailable for this session.");
    if (support.get(context.agent.id)?.status !== "available") throw new Error("Steps tool delivery is unconfirmed. Reopen the session normally before publishing.");
    const handle = context.paseo.agents.ref(context.agent.id);
    const found = await handle.refresh();
    const turnId = found?.agent.activeTurn?.turnId;
    if (!found || found.agent.provider !== context.agent.provider || !turnId) throw new Error("No matching active provider turn. Do not publish stale steps.");
    const page = await handle.timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
    const entry = [...page.entries].reverse().find(entry => entry.turnId === turnId && promptText(entry.item) !== null);
    if (!entry) throw new Error("Current request is not available. No steps were changed.");
    const item = entry.item as { messageId?: string; callId?: string };
    const requestId = item.messageId || item.callId;
    if (!requestId) throw new Error("Current request has no stable identity. No steps were changed.");
    return { handle, requestId, turnId, data: { requestId, requestAt: entry.timestamp ?? null, request: hideSecrets(promptText(entry.item) ?? "").slice(0, 1200), turnId }, page };
  };
  const tool = defineAgentTool({
    name: STEPS_UPDATE_TOOL,
    title: "Update Steps",
    description: STEPS_INSTRUCTION + " Writes only your own chat. Read returns the request token; update rejects another request's token. Whole-list replacement, maximum 100 tasks of 1000 characters.",
    input: stepsUpdateInput,
    async execute(raw, context) {
      const input = stepsUpdateInput.parse(raw);
      const current = await source(context);
      if (input.action === "read") {
        const { latestSteps } = await import("../shared/steps");
        const result = { request_id: current.requestId, request: current.data.request, steps: latestSteps(current.page.entries) };
        return { text: JSON.stringify(result), structuredContent: result };
      }
      if (input.request_id !== current.requestId) throw new Error("The request changed. Read Steps again; no update was published.");
      const payload = stepsPublication.parse({ steps: input.steps, source: current.data });
      context.signal.throwIfAborted();
      await current.handle.timeline.append({ type: "plugin", id: `steps:${randomUUID()}`, kind: STEPS_PUBLICATION_KIND, version: 1, data: payload });
      return { text: payload.steps.length ? `Recorded ${payload.steps.length} steps for this request.` : "Cleared the task list for this request.", structuredContent: { request_id: current.requestId, count: payload.steps.length } };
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
