import { useAgent, usePaseo, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Platform, View } from "react-native";
import { z } from "zod";
import type { AgentTimelineItem } from "../agent-types";
import { ImagesItem } from "../media/views";
import { createHtmlItem, type PageActions } from "../pages/html-item";
import type { HtmlData } from "../pages/html-rows";
import { createDeliverableStore } from "./deliverable-store";
import { deliverableKey, finalDeliverables, outputImages, type DeliverableEntry } from "./deliverables";
import { liveBlock } from "./live-block";
import { LiveControls } from "./live-controls";
import { Prose } from "./prose";

const ANSWER_MARK = { dataSet: { cpAnswer: "" } } as object;
export const ANSWER_ROW_KIND = "polish-answer";
export const answerSchema = z.object({ text: z.string(), messageId: z.string().optional(), pages: z.boolean().optional(), streaming: z.boolean().optional() });
export function createDeliverableRows(actions: PageActions) {
  const store = createDeliverableStore();
  const claims = new Map<string, Map<string, number>>();
  const listeners = new Set<() => void>();
  let revision = 0;
  const notify = () => { revision++; listeners.forEach((listener) => listener()); };
  const subscribeClaims = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

  function useHistory(agentId: string, targetKey?: string, streaming = false) {
    const paseo = usePaseo();
    const subscribe = useCallback((listener: () => void) => streaming ? () => {} : store.observe(paseo, agentId, listener, targetKey), [paseo, agentId, targetKey, streaming]);
    const entries = useSyncExternalStore(subscribe, () => store.snapshot(agentId));
    return { entries, activeTurn: store.activeTurn(agentId) };
  }

  function sourceClaimed(agentId: string, entries: readonly DeliverableEntry[], key: string, state: { activeTurn?: string | null; running?: boolean }) {
    for (const { item } of entries) {
      if (item.type !== "assistant_message" || !claims.get(agentId)?.has(deliverableKey(item)!)) continue;
      if (finalDeliverables(entries, item, state)?.sources.includes(key)) return true;
    }
    return false;
  }
  const Page = createHtmlItem(actions);
  function PageSource(props: PluginTimelineItemProps<HtmlData & { sourceCallId?: string }>) {
    const { entries, activeTurn } = useHistory(props.agentId, props.item.data.sourceCallId ? `tool:${props.item.data.sourceCallId}` : undefined);
    const running = useAgent(props.agentId, (agent) => agent.status === "running") ?? false;
    useSyncExternalStore(subscribeClaims, () => revision);
    if (props.item.data.sourceCallId && sourceClaimed(props.agentId, entries, `tool:${props.item.data.sourceCallId}`, { activeTurn, running })) return null;
    return <Page {...props} />;
  }
  function Answer(props: PluginTimelineItemProps<z.output<typeof answerSchema>>) {
    const { text, streaming, messageId } = props.item.data;
    const source: AgentTimelineItem = { type: "assistant_message", text: props.item.data.text, ...(props.item.data.messageId && { messageId: props.item.data.messageId }) };
    const key = deliverableKey(source)!;
    const { entries, activeTurn } = useHistory(props.agentId, streaming ? undefined : key, streaming);
    const running = useAgent(props.agentId, (agent) => agent.status === "running") ?? false;
    const data = streaming ? undefined : finalDeliverables(entries, source, { activeTurn, running });
    const owns = !!data;
    useEffect(() => {
      if (!owns) return;
      const owned = claims.get(props.agentId) ?? new Map<string, number>();
      claims.set(props.agentId, owned);
      owned.set(key, (owned.get(key) ?? 0) + 1);
      notify();
      return () => {
        const count = owned.get(key) ?? 0;
        if (count <= 1) owned.delete(key); else owned.set(key, count - 1);
        if (!owned.size) claims.delete(props.agentId);
        notify();
      };
    }, [props.agentId, key, owns]);
    useSyncExternalStore(subscribeClaims, () => revision);
    if (!streaming && sourceClaimed(props.agentId, entries, key, { activeTurn, running })) return null;
    const block = Platform.OS === "web" && liveBlock(text, !!streaming);
    const identity = block && messageId && props.host?.id ? JSON.stringify([props.host.id, props.agentId, messageId]) : undefined;
    const content = block ? <>
      {!!block.before.trim() && <Prose text={block.before} />}
      <LiveControls key={identity ? JSON.stringify([identity, streaming ? null : text]) : JSON.stringify([props.host?.id, props.agentId, props.timestamp?.getTime()])}
        rows={block.rows} colors={props.theme.colors} identity={identity} revision={streaming ? undefined : text} />
      {!!block.after.trim() && <Prose text={block.after} />}
    </> : <Prose text={text} />;
    const ownImages = streaming ? undefined : outputImages(source.text);
    const images = data?.images ?? ownImages;
    // Match Paseo's streaming reply until web density styling sets the padding for both.
    return <View {...ANSWER_MARK} style={{ minWidth: 0, gap: 12, paddingVertical: ownImages ? 0 : 12 }}>
      {!ownImages ? content : null}
      {props.item.data.pages !== false ? data?.pages.map((page, index) => <Page key={page.id ?? index} {...props} item={{ ...props.item, data: page }} />) : null}
      {images?.length ? <ImagesItem {...props} item={{ ...props.item, data: { images } }} /> : null}
    </View>;
  }
  return { Answer, PageSource };
}
