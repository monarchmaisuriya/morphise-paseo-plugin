import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { AgentTimelineItem } from "../agent-types";
import { deliverableKey } from "./deliverables";

type Entry = { item: AgentTimelineItem; turnId?: string; contiguous?: false };
type Snapshot = readonly Entry[];
type Paseo = PluginClientContext["paseo"];
const EMPTY: Snapshot = Object.freeze([]);

/** One store per renderer scope; only mounted observers retain timelines. */
export function createDeliverableStore() {
  const agents = new Map<string, {
    entries: Snapshot;
    listeners: Set<() => void>;
    targets: Map<() => void, string>;
    activeTurn: string | null | undefined;
    refresh: () => void;
    stop: () => void;
  }>();

  function subscribe(paseo: Paseo, agentId: string, listener: () => void, targetKey?: string): () => void {
    // Provider panes do not have a daemon timeline to observe.
    if (agentId.startsWith("provider:")) return () => {};
    let state = agents.get(agentId);
    const notify = () => listener();
    if (!state) {
      state = { entries: EMPTY, listeners: new Set([notify]), targets: new Map(targetKey ? [[notify, targetKey]] : []), activeTurn: undefined, refresh: () => {}, stop: () => {} };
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
      let lifecycle = 0;

      const setActiveTurn = (turnId: string | null | undefined) => {
        if (current.activeTurn === turnId) return;
        current.activeTurn = turnId;
        current.entries = [...current.entries];
        current.listeners.forEach((notify) => notify());
      };

      const clear = () => {
        committed = false;
        const changed = current.entries !== EMPTY || current.activeTurn !== undefined;
        current.activeTurn = undefined;
        current.entries = EMPTY;
        if (changed) current.listeners.forEach((notify) => notify());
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
        const lifecycleAtStart = lifecycle;
        let succeeded = false;
        try {
          let page = await timeline.refetch({ direction: "tail", limit: 1000, projection: "projected", wholeTurns: true });
          if (closed) return;
          succeeded = true;
          if (mine !== generation) return;
          const agent = page.agent;
          const pending = new Set(current.targets.values());
          const windows: Entry[][] = [];
          let boundary = false;
          let tail = true;
          let skipped = false;
          while (true) {
            const entries = page.entries.map(({ item, turnId }) => ({ item, turnId }));
            let retain = tail || boundary;
            if (boundary && entries.some(({ item }) => item.type === "user_message")) boundary = false;
            for (const key of pending) {
              const at = entries.findIndex(({ item }) => deliverableKey(item) === key);
              if (at < 0) continue;
              retain = true;
              pending.delete(key);
              if (!entries.slice(0, at).some(({ item }) => item.type === "user_message")) boundary = true;
            }
            if (retain) {
              if (skipped && windows[0]?.[0]) windows[0][0].contiguous = false;
              windows.unshift(entries);
              skipped = false;
            } else skipped = true;
            if ((!pending.size && !boundary) || !page.hasOlder) break;
            const cursor = page.startCursor;
            if (!cursor) throw new Error("Timeline has older entries without a start cursor");
            page = await timeline.refetch({ direction: "before", cursor, limit: 1000, projection: "projected", wholeTurns: true });
            if (closed || mine !== generation) return;
            if (page.staleCursor || page.gap || (page.startCursor && (page.startCursor.epoch !== cursor.epoch || page.startCursor.seq >= cursor.seq))) {
              throw new Error("Timeline history changed or did not advance while loading deliverables");
            }
            tail = false;
          }
          const entries = windows.flat();
          current.entries = entries.length ? entries : EMPTY;
          if (agent && lifecycleAtStart === lifecycle) {
            current.activeTurn = agent?.activeTurn?.turnId ?? (agent?.status === "idle" || agent?.activeTurn === null ? null : undefined);
          }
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

      current.refresh = () => {
        generation++;
        schedule();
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
        } else if (event.type === "turn_started") {
          lifecycle++;
          setActiveTurn(event.turnId);
          schedule();
        } else if (event.type === "turn_completed" || event.type === "turn_failed" || event.type === "turn_canceled") {
          lifecycle++;
          if (!event.turnId || current.activeTurn === undefined || current.activeTurn === event.turnId) setActiveTurn(null);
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
    } else {
      state.listeners.add(notify);
      if (targetKey) {
        state.targets.set(notify, targetKey);
        state.refresh();
      }
    }

    const current = state;
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      current.listeners.delete(notify);
      const hadTarget = current.targets.delete(notify);
      if (current.listeners.size) {
        if (hadTarget) current.refresh();
        return;
      }
      agents.delete(agentId);
      current.stop();
    };
  }

  return {
    subscribe,
    observe: subscribe,
    snapshot: (agentId: string): Snapshot => agents.get(agentId)?.entries ?? EMPTY,
    activeTurn: (agentId: string): string | null | undefined => agents.get(agentId)?.activeTurn,
  };
}
