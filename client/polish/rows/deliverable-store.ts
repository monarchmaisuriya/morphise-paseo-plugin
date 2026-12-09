import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { AgentTimelineItem } from "../agent-types";

type Entry = { item: AgentTimelineItem; turnId?: string };
type Snapshot = readonly Entry[];
type Paseo = PluginClientContext["paseo"];
const EMPTY: Snapshot = Object.freeze([]);

/** One store per renderer scope; only mounted observers retain timelines. */
export function createDeliverableStore() {
  const agents = new Map<string, {
    entries: Snapshot;
    listeners: Set<() => void>;
    stop: () => void;
  }>();

  function subscribe(paseo: Paseo, agentId: string, listener: () => void): () => void {
    // Provider panes do not have a daemon timeline to observe.
    if (agentId.startsWith("provider:")) return () => {};
    let state = agents.get(agentId);
    const notify = () => listener();
    if (!state) {
      state = { entries: EMPTY, listeners: new Set([notify]), stop: () => {} };
      agents.set(agentId, state);
      const current = state;
      const timeline = paseo.agents.ref(agentId).timeline;
      let closed = false;
      let ready = false;
      let queued = false;
      let loading = false;
      let dirty = false;
      let committed = false;
      let generation = 0;

      const clear = () => {
        committed = false;
        if (current.entries === EMPTY) return;
        current.entries = EMPTY;
        current.listeners.forEach((notify) => notify());
      };

      const schedule = () => {
        dirty = true;
        if (closed || !ready || queued || loading) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (!closed && ready && dirty && !loading) void load();
        });
      };

      const load = async () => {
        loading = true;
        dirty = false;
        const mine = generation;
        let succeeded = false;
        try {
          const page = await timeline.refetch({ direction: "tail", limit: 1000, projection: "projected", wholeTurns: true });
          if (closed) return;
          succeeded = true;
          if (mine !== generation) return;
          current.entries = page.entries.length ? page.entries.map(({ item, turnId }) => ({ item, turnId })) : EMPTY;
          committed = true;
          current.listeners.forEach((notify) => notify());
        } catch (error) {
          if (!closed) {
            clear();
            console.warn(`[morphise] Couldn't load deliverables for agent ${agentId}`, error);
          }
        } finally {
          loading = false;
          // An unsuccessful read waits for a new event rather than retrying itself.
          if (!closed && succeeded && dirty) schedule();
          else dirty = false;
        }
      };

      const subscription = timeline.subscribe((payload) => {
        if (closed || payload.agentId !== agentId) return;
        const { event } = payload;
        if (event.type === "error") {
          ready = false;
          generation++;
          clear();
          console.warn(`[morphise] Couldn't follow deliverables for agent ${agentId}`, event.error);
        } else if (event.type === "replacement" || event.type === "subscription_restored" || event.type === "rewind") {
          generation++;
          clear();
          schedule();
        } else if (event.type === "turn_completed" || event.type === "turn_failed" || event.type === "turn_canceled") {
          schedule();
        } else if (event.type === "timeline") {
          // Completion reloads committed text. Only the first fetch must catch text
          // that arrived while history was being read, without a fetch per chunk.
          const text = event.item.type === "assistant_message" || event.item.type === "reasoning";
          if (!text || !committed) schedule();
        }
      });
      subscription.ready.then(() => {
        if (closed) return;
        ready = true;
        schedule();
      }, (error: unknown) => {
        if (!closed) console.warn(`[morphise] Couldn't follow deliverables for agent ${agentId}`, error);
      });
      current.stop = () => {
        closed = true;
        generation++;
        subscription();
      };
    } else state.listeners.add(notify);

    const current = state;
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      current.listeners.delete(notify);
      if (current.listeners.size) return;
      agents.delete(agentId);
      current.stop();
    };
  }

  return {
    subscribe,
    observe: subscribe,
    snapshot: (agentId: string): Snapshot => agents.get(agentId)?.entries ?? EMPTY,
  };
}
