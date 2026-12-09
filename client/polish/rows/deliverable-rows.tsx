import { useAgent, usePaseo, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { View } from "react-native";
import { z } from "zod";
import type { AgentTimelineItem } from "../agent-types";
import { ImagesItem } from "../media/views";
import { createHtmlItem, type PageActions } from "../pages/html-item";
import type { HtmlData } from "../pages/html-rows";
import { createDeliverableStore } from "./deliverable-store";
import { deliverableKey, finalDeliverables, outputImages, type DeliverableEntry } from "./deliverables";
import { Prose } from "./prose";

export const ANSWER_ROW_KIND = "polish-answer";
export const answerSchema = z.object({ text: z.string(), messageId: z.string().optional(), pages: z.boolean().optional() });
export function createDeliverableRows(actions: PageActions) {
  const store = createDeliverableStore();
  const claims = new Map<string, Map<string, number>>();
  const listeners = new Set<() => void>();
  let revision = 0;
  const notify = () => { revision++; listeners.forEach((listener) => listener()); };
  const subscribeClaims = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

  function useHistory(agentId: string) {
    const paseo = usePaseo();
    const subscribe = useCallback((listener: () => void) => store.observe(paseo, agentId, listener), [paseo, agentId]);
    return useSyncExternalStore(subscribe, () => store.snapshot(agentId));
  }

  function sourceClaimed(agentId: string, entries: readonly DeliverableEntry[], key: string) {
    for (const { item } of entries) {
      if (item.type !== "assistant_message" || !claims.get(agentId)?.has(deliverableKey(item)!)) continue;
      if (finalDeliverables(entries, item)?.sources.includes(key)) return true;
    }
    return false;
  }
  const Page = createHtmlItem(actions);
  function PageSource(props: PluginTimelineItemProps<HtmlData & { sourceCallId?: string }>) {
    const entries = useHistory(props.agentId);
    useSyncExternalStore(subscribeClaims, () => revision);
    const running = useAgent(props.agentId, (agent) => agent.status === "running") ?? false;
    if (!running && props.item.data.sourceCallId && sourceClaimed(props.agentId, entries, `tool:${props.item.data.sourceCallId}`)) return null;
    return <Page {...props} />;
  }
  function Answer(props: PluginTimelineItemProps<z.output<typeof answerSchema>>) {
    const entries = useHistory(props.agentId);
    const running = useAgent(props.agentId, (agent) => agent.status === "running") ?? false;
    const source: AgentTimelineItem = { type: "assistant_message", text: props.item.data.text, ...(props.item.data.messageId && { messageId: props.item.data.messageId }) };
    const data = running ? undefined : finalDeliverables(entries, source);
    const key = deliverableKey(source)!;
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
    if (!running && sourceClaimed(props.agentId, entries, key)) return null;
    const ownImages = outputImages(source.text);
    const images = data?.images ?? ownImages;
    return <View style={{ minWidth: 0, gap: 12 }}>
      {!ownImages ? <Prose text={source.text} /> : null}
      {props.item.data.pages !== false ? data?.pages.map((page, index) => <Page key={page.id ?? index} {...props} item={{ ...props.item, data: page }} />) : null}
      {images?.length ? <ImagesItem {...props} item={{ ...props.item, data: { images } }} /> : null}
    </View>;
  }
  return { Answer, PageSource };
}
