// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): client/html.ts
import { z } from "zod";
import { isHtmlTool, pageSource, readHeights, readPageId, readReplaces, readCheckStatus } from "../../../shared/polish/html";
import { hasResourcePolicy, resourceSource } from "../../../shared/polish/page-policy";
import { markReplaced } from "./replaced";
import type { ToolCallItem } from "../agent-types";

// The HTML page row: its timeline kind, and its data for a finished html_render call (undefined
// for any other tool call). The rows part calls htmlRowData from the tool_call transformer.
export const HTML_ROW_KIND = "polish-html";

// `heights`: width → height pairs the daemon measured when it checked the page, sorted by width; absent on pages it couldn't check, pages
// published with force, and older ones. `stored`: set only when Paseo cut the page to fit the timeline, to the id html_render stored the
// whole page under, or null for a page published before it stored them.
export const htmlSchema = z.object({
  title: z.string(),
  html: z.string(),
  heights: z.array(z.tuple([z.number(), z.number()])).min(1).optional(),
  stored: z.string().nullable().optional(),
  // The id html_render stored the page under, and the earlier page it updates (both absent on older pages).
  id: z.string().optional(),
  replaces: z.string().optional(),
  sourceCallId: z.string().optional(),
  checkStatus: z.enum(["passed", "unavailable", "bypassed"]).optional(),
});
export type HtmlData = z.output<typeof htmlSchema>;

// The marker Paseo (0.15+) ends a string with when it cuts a timeline item to its size limit (cutString in agent-timeline-content.ts).
const CUT = /…\[truncated [\d.]+ (?:B|KB|MB)\]$/;

/**
 * The page a finished html_render call published, read from the call's own input, plus the heights the daemon added to its output
 * (readHeights); failed calls (the tool rejected the page) stay tool rows.
 */
export function htmlRowData(item: ToolCallItem): HtmlData | undefined {
  if (item.status !== "completed" || !isHtmlTool(item.name)) return undefined;
  // The call's own shape, whatever detail type the provider chose for a tool it doesn't recognise.
  const { detail } = item;
  const input = ("input" in detail ? detail.input : undefined) as { title?: unknown; html?: unknown; mode?: unknown; preview?: unknown } | null | undefined;
  const output = ("output" in detail ? detail.output : undefined) as { isError?: unknown } | null | undefined;
  if (output?.isError === true) return undefined;
  const id = readPageId(output);
  // Published from html_preview: the call names the preview, not the page, so the page is loaded by the id it was published under.
  if (typeof input?.html !== "string") {
    if (typeof input?.preview !== "string" || !id) return undefined;
    const replaced = readReplaces(output);
    if (replaced) markReplaced(replaced);
    const checked = readCheckStatus(output);
    const measured = readHeights(output);
    return { title: typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Page", html: "", stored: id, id, ...(measured && { heights: measured }), ...(replaced && { replaces: replaced }), ...(checked && { checkStatus: checked }) };
  }
  const heights = readHeights(output);
  const cut = CUT.test(input.html);
  const replaces = readReplaces(output);
  const checkStatus = readCheckStatus(output);
  // The earlier page now shows "Updated below" (./replaced.ts); page ids are content hashes, so this needs no chat.
  if (replaces) markReplaced(replaces);
  const source = pageSource(input.html, input.mode === "mockup" || input.mode === "report" ? input.mode : undefined);
  return { title: typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Page", html: hasResourcePolicy(output) ? resourceSource(source) : source, ...(heights && { heights }), ...(cut && { stored: id ?? null }), ...(id && { id }), ...(replaces && { replaces }), ...(checkStatus && { checkStatus }) };
}
