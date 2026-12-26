import type { PaseoApi } from "./sdk";
import { type ResolvedSwarm, resolveAgentInfo, resolveSwarmByConversationId } from "./agy-resolve";
import { ActivityReader } from "./activity";
import type { SwarmRuntime } from "./runtime";

export interface BoardTarget {
  conversationId: string | null;
  title: string;
  swarm: ResolvedSwarm | null;
}

/** `live` reads current members' sessions first; `all` includes those that are gone. */
export type ResolveBoard = (paseo: PaseoApi, agentId: string, activity?: "live" | "all") => Promise<BoardTarget>;

/** Finds the swarm to show for a session: a Paseo swarm by agent ID, or agy's own by conversation ID. */
export function boardResolver(runtime?: SwarmRuntime, externalHistory = async () => false): ResolveBoard {
  const reader = new ActivityReader();
  return async (paseo, agentId, activity) => {
    const own = runtime?.find(agentId);
    if (!own) {
      const empty = { conversationId: null, title: "", swarm: null };
      if (!(await externalHistory())) return empty;
      const { conversationId, title } = await resolveAgentInfo(paseo, agentId);
      if (!(await externalHistory())) return empty;
      const swarm = conversationId ? resolveSwarmByConversationId(conversationId) : null;
      return { conversationId, title, swarm };
    }
    if (activity) await reader.refresh(paseo, own, activity === "all");
    return {
      conversationId: agentId,
      title: own.title,
      swarm: { appData: own.root, swarmId: own.id, dir: own.dir, member: own.nameOf(agentId) ?? null },
    };
  };
}
