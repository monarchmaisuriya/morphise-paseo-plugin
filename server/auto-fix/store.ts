// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { CONSENT_METADATA_KEY, WATCH_STATE_METADATA_KEY, WatchStateSchema, type WatchState } from "../../shared/auto-fix/types";
export type PaseoApi = PluginHandlerContext["paseo"];

export class InvalidWatchStateError extends Error {}
function parse(value: unknown, agentId: string): WatchState | null {
  if (value === undefined || value === null) return null;
  const parsed = WatchStateSchema.safeParse(value);
  if (!parsed.success) throw new InvalidWatchStateError(`Auto-fix metadata on ${agentId} is invalid: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  const state = parsed.data;
  if (state.agentId !== agentId) throw new InvalidWatchStateError(`Auto-fix metadata on ${agentId} belongs to a different agent`);
  return state;
}
export async function loadState(paseo: PaseoApi, agentId: string): Promise<WatchState | null> {
  const ref = paseo.agents.ref(agentId);
  await ref.refresh();
  return parse(ref.metadata?.[WATCH_STATE_METADATA_KEY], agentId);
}
export async function saveState(paseo: PaseoApi, state: WatchState, consent?: boolean): Promise<void> {
  await paseo.agents.ref(state.agentId).setMetadata({ [WATCH_STATE_METADATA_KEY]: WatchStateSchema.parse(state), ...(consent === undefined ? {} : { [CONSENT_METADATA_KEY]: consent }) });
}
export async function revokeState(paseo: PaseoApi, agentId: string): Promise<void> {
  await paseo.agents.ref(agentId).setMetadata({ [CONSENT_METADATA_KEY]: false, [WATCH_STATE_METADATA_KEY]: null });
}
export async function listStates(paseo: PaseoApi, quarantine: (agent: { id: string; cwd: string; workspaceId: string | null }, error: InvalidWatchStateError) => void): Promise<WatchState[]> {
  const states: WatchState[] = [];
  let cursor: string | undefined;
  do {
    const page = await paseo.agents.list({ page: { limit: 200, ...(cursor ? { cursor } : {}) } });
    for (const { agent } of page.entries) {
      if (agent.archivedAt || agent.background) continue;
      try {
        const state = parse(agent.metadata?.[WATCH_STATE_METADATA_KEY], agent.id);
        if (state) states.push(state);
      } catch (error) {
        if (!(error instanceof InvalidWatchStateError)) throw error;
        quarantine({ id: agent.id, cwd: agent.cwd, workspaceId: agent.workspaceId ?? null }, error);
      }
    }
    if (page.pageInfo.hasMore && (!page.pageInfo.nextCursor || page.pageInfo.nextCursor === cursor)) throw new Error("Auto-fix agent listing did not advance its pagination cursor");
    cursor = page.pageInfo.hasMore ? page.pageInfo.nextCursor ?? undefined : undefined;
  } while (cursor);
  return states;
}
