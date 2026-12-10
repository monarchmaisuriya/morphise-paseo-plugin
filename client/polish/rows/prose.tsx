import { Markdown } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";

// Marks Morphise's own markdown (data-morphise-prose on web), which sits outside Paseo's reply element, so the chat's web
// styles reach it too.
const PROSE_MARK = { dataSet: { morphiseProse: "" } } as object;

/**
 * Markdown an agent wrote, drawn inside Morphise's rows (a reply folded into merged steps, a tool row's text) by Paseo's own renderer,
 * so headings, lists, links, code and tables look exactly as they do in a reply.
 */
export function Prose({ text }: { text: string }) {
  return (
    <View {...PROSE_MARK}>
      <Markdown>{text.trim()}</Markdown>
    </View>
  );
}
