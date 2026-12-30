// Paseo asks plugins about a permission request before it lists it (agent.permission.before), and a request one of them
// answers is never listed and never closed (no agent.permission.after). So the hook alone does not say that someone has
// to answer: this looks at the agent afterwards, and tells once the request really waits.

export interface PermissionPaseo {
  agents: { ref(id: string): { refresh(): Promise<{ agent: { pendingPermissions?: readonly { id: string }[] } } | null> } };
}

// Paseo asks plugins one after another and gives each 30 seconds, so the looks go on for about two minutes.
export const LOOK_AFTER_MS = [250, 500, 1000, 2000, 4000, 8000, 15_000, 30_000, 60_000];

export function createPendingPermissions(paseo: () => PermissionPaseo, waits: readonly number[] = LOOK_AFTER_MS) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const key = (agentId: string, requestId: string) => `${agentId}\0${requestId}`;
  const settled = (agentId: string, requestId: string) => { clearTimeout(timers.get(key(agentId, requestId))); timers.delete(key(agentId, requestId)); };
  return {
    /** Returns at once: the hook that calls this holds the request back until it answers. */
    watch(agentId: string, requestId: string, onPending: () => unknown) {
      const id = key(agentId, requestId);
      settled(agentId, requestId);
      const look = (attempt: number) => {
        const timer = setTimeout(async () => {
          const agent = (await paseo().agents.ref(agentId).refresh().catch(() => null))?.agent;
          if (timers.get(id) !== timer) return;
          if (agent?.pendingPermissions?.some((request) => request.id === requestId)) { timers.delete(id); await onPending(); }
          else if (attempt + 1 < waits.length) look(attempt + 1);
          else timers.delete(id);
        }, waits[attempt]);
        timers.set(id, timer);
      };
      look(0);
    },
    settled,
    stop() { for (const timer of timers.values()) clearTimeout(timer); timers.clear(); },
  };
}
