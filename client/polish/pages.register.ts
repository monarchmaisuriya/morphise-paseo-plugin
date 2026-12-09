import type { PolishPart } from "./context";
import { HTML_ROW_KIND, htmlSchema } from "./pages/html-rows";
import { ANSWER_ROW_KIND, answerSchema, createDeliverableRows } from "./rows/deliverable-rows";

// HTML pages (on unless turned off): draws the rows the chat-rows transformer makes from finished html_render calls
// (htmlRowData), with what a page can do in a chat (fill the message box, save to Bookmarks). Registered whatever the
// option says, so pages an agent published while it was on still show after it is turned off. Returns cleanup.
export const registerPages: PolishPart = ({ client, bookmarkPage }) => {
  const { Answer, PageSource } = createDeliverableRows({ composers: client.composers, bookmarkPage });
  const removers = [
    client.addTimelineRenderer({ kind: HTML_ROW_KIND, version: 1, schema: htmlSchema, Component: PageSource }),
    client.addTimelineRenderer({ kind: ANSWER_ROW_KIND, version: 1, schema: answerSchema, Component: Answer }),
  ];
  return () => removers.forEach((remove) => void remove());
};
