import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { briefLines, briefLinesChanged, type ChatLine } from "../shared/chat-brief";
import { createValueStore, type ValueStore } from "./profile-store";

export type ChatLines = ReadonlyMap<string, ChatLine>;

/** What each chat asks of the person, for the sidebar's rows. Only this host's: a plugin's calls reach its own host alone. */
export function followChatLines(client: Pick<PluginClientContext, "rpc" | "subscribe">): { store: ValueStore<ChatLines>; stop(): void } {
  const store = createValueStore<ChatLines>(new Map());
  let newest = 0, stopped = false;
  const read = async () => {
    const mine = ++newest;
    try {
      const { lines } = await client.rpc(briefLines, {});
      if (stopped || mine !== newest) return;
      // A line that says the same keeps its object, so its row is not drawn again.
      const before = store.get();
      store.set(new Map(lines.map((line) => { const old = before.get(line.agentId); return [line.agentId, old && old.kind === line.kind && old.text === line.text ? old : line]; })));
    } catch (error) { if (!stopped) console.error("[morphise] what chats ask could not be read; sidebar rows keep what they show", error); }
  };
  const closed = (error: unknown) => { if (error && !stopped) console.error("[morphise] sidebar rows stopped following what chats ask", error); };
  const changes = client.subscribe(briefLinesChanged, {}, () => void read(), { onClosed: ({ error }) => closed(error) });
  void changes.ready.catch(closed);
  void read();
  return { store, stop: () => { stopped = true; void changes.release(); } };
}

/** One chat's line; a row redraws only when its own line does. */
export function useChatLine(store: ValueStore<ChatLines>, agentId: string | null): ChatLine | null {
  const read = () => (agentId === null ? null : store.get().get(agentId) ?? null);
  return useSyncExternalStore(store.subscribe, read, read);
}
