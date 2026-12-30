import type { PluginHookContext } from "@getpaseo/plugin/server";
import { recapOn, TURN_RECAP_KIND, turnRecap } from "../shared/chat-view";
import { activeProfile, type ProfileDocument } from "../shared/document";
import { readTurn } from "../shared/timeline-back";
import type { SettingsState } from "./settings-watch";

// After each turn of a top-level chat, when the Chat setting "Add a recap after each turn" is on,
// appends one row that sums the turn up. Sub-agents get none, so a parent chat is not filled
// with its helpers' recaps, and nor do background agents, whose chats nobody reads. A failure to build or add the row is logged, never thrown into Paseo.

interface ProfileReader {
  read(): Promise<SettingsState<ProfileDocument>>;
}

interface TurnEnded {
  agent: { id: string; parentAgentId: string | null; background?: boolean };
  turnId: string | null;
  outcome: { kind: "completed" } | { kind: "failed"; error: { message: string } } | { kind: "canceled"; reason: string };
}

interface TurnMetricsEntry {
  turnId?: string;
  turnMetrics?: readonly { label: string; value: string }[];
}

// Agent settings and lastUsage have no ended-turn identity. Timeline metrics do, but their
// token and cost values are rounded display strings, not structured usage counts.
export function turnDetails(entries: readonly TurnMetricsEntry[], turnId: string | null) {
  if (turnId === null) return null;
  const metrics = entries.findLast((entry) => entry.turnId === turnId && entry.turnMetrics?.length)?.turnMetrics;
  const model = metrics?.find((metric) => metric.label.toLowerCase() === "model")?.value;
  return model ? { model, thinking: null, usage: null } : null;
}

export function createTurnRecap(profile: ProfileReader) {
  return async ({ agent, turnId, outcome }: TurnEnded, { paseo }: Pick<PluginHookContext, "paseo">) => {
    if (agent.parentAgentId || agent.background || turnId === null) return;
    // Capture the cutoff before asynchronous reads; exact turn IDs establish ownership.
    const endedAt = Date.now();
    try {
      const state = await profile.read();
      if (state.status !== "ready") return;
      const chat = activeProfile(state.values).chat;
      if (!recapOn(chat) || chat?.enabled === false) return;
      const handle = paseo.agents.ref(agent.id);
      const entries = await readTurn(handle.timeline, turnId);
      const recap = turnRecap(entries, endedAt, outcome.kind, outcome.kind === "failed" ? outcome.error.message : outcome.kind === "canceled" ? outcome.reason : "");
      if (!recap) return console.warn(`[morphise] No turn recap for ${agent.id}: turn ${turnId}'s prompt is not in the timeline`);
      // The recap tells what a turn left behind: changed files and failures. A finished turn with neither has
      // nothing to add to Paseo's own "Worked for …".
      if (recap.files.length === 0 && recap.failed.length === 0 && recap.outcome === "completed") return;
      // The recap is plain data (numbers, strings, arrays), so it goes into the timeline as JSON.
      const data = JSON.parse(JSON.stringify({ ...recap, details: turnDetails(entries, turnId) })) as Record<string, never>;
      await handle.timeline.append({ type: "plugin", id: `${TURN_RECAP_KIND}:${recap.prompt}:${turnId}`, kind: TURN_RECAP_KIND, version: 1, data });
    } catch (error) {
      console.error("[morphise] Could not add the turn recap", error);
    }
  };
}
