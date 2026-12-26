import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Platform, View } from "react-native";
import { z } from "zod";
import { ImagesItem } from "../media/views";
import { createHtmlItem, type PageActions } from "../pages/html-item";
import { imageOnly } from "./model";
import { liveBlock } from "./live-block";
import { LiveControls } from "./live-controls";
import { Prose } from "./prose";

const ANSWER_MARK = { dataSet: { cpAnswer: "" } } as object;
export const ANSWER_ROW_KIND = "polish-answer";
export const answerSchema = z.object({ text: z.string(), messageId: z.string().optional(), streaming: z.boolean().optional() });
export function createDeliverableRows(actions: PageActions) {
  function Answer(props: PluginTimelineItemProps<z.output<typeof answerSchema>>) {
    const { text, streaming, messageId } = props.item.data;
    const block = Platform.OS === "web" && liveBlock(text, !!streaming);
    const identity = block && messageId && props.host?.id ? JSON.stringify([props.host.id, props.agentId, messageId]) : undefined;
    const content = block ? <>
      {!!block.before.trim() && <Prose text={block.before} />}
      <LiveControls key={identity ? JSON.stringify([identity, streaming ? null : text]) : JSON.stringify([props.host?.id, props.agentId, props.timestamp?.getTime()])}
        rows={block.rows} colors={props.theme.colors} identity={identity} revision={streaming ? undefined : text} />
      {!!block.after.trim() && <Prose text={block.after} />}
    </> : <Prose text={text} />;
    const images = streaming ? undefined : imageOnly(text);
    // Match Paseo's streaming reply until web density styling sets the padding for both.
    return <View {...ANSWER_MARK} style={{ minWidth: 0, gap: 12, paddingVertical: images ? 0 : 12 }}>
      {images ? <ImagesItem {...props} item={{ ...props.item, data: { images } }} /> : content}
    </View>;
  }
  return { Answer, PageSource: createHtmlItem(actions) };
}
