// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): test/html.test.mjs
import { describe, expect, it } from "vitest";
import { heightsLine, pageIdLine } from "../../../shared/polish/html";
import type { ToolCallItem } from "../agent-types";
import { htmlRowData } from "./html-rows";
import { isReplaced } from "./replaced";

const call = (name: string, input: unknown, extra: Record<string, unknown> = {}) =>
  ({ type: "tool_call", callId: "1", name, status: "completed", error: null, detail: { type: "unknown", input, output: null }, ...extra }) as unknown as ToolCallItem;
const withOutput = (name: string, input: unknown, output: unknown) => call(name, input, { detail: { type: "unknown", input, output } });

describe("htmlRowData", () => {
  it("reads Morphise page tools without losing historical server names", () => {
    const page = { title: "Chart", html: "<p>x</p>" };
    expect(htmlRowData(call("mcp__morphise_pages__html_render", page))).toEqual(page);
    expect(htmlRowData(call("morphise_pages.html_render", page))).toEqual(page);
    expect(htmlRowData(call("mcp_morphise_pages__html_render_53e28128e555", page))).toEqual(page);
    expect(htmlRowData(call("morphise_pages / html_render", page))).toEqual(page);
    expect(htmlRowData(call("chat_polish.html_render", page))).toEqual(page);
    expect(htmlRowData(call("other_morphise_pages.html_render", page))).toBeUndefined();
  });
  it("carries explicit mockup styling into inline page source", () => {
    expect(htmlRowData(call("morphise_pages.html_render", { title: "Design", html: "<button>Demo</button>", mode: "mockup" }))?.html).toBe("<!-- morphise-page-mode: mockup-v1 -->\n<button>Demo</button>");
  });
  it("reconstructs the published policy from output without changing historical calls", () => {
    const input = { title: "Page", html: "<p>x</p>" };
    expect(htmlRowData(withOutput("morphise_pages.html_render", input, { content: [{ type: "text", text: "Page resource policy: self-contained-v1" }] }))?.html).toBe("<!-- morphise-resources: self-contained-v1 -->\n<p>x</p>");
    expect(htmlRowData(withOutput("chat_polish.html_render", input, { output: "Shown." }))?.html).toBe("<p>x</p>");
  });
  it("distinguishes unavailable and bypassed checks without inferring historical success", () => {
    const input = { title: "Page", html: "<p>x</p>" };
    expect(htmlRowData(withOutput("morphise_pages.html_render", input, { output: "Page layout check: unavailable" }))?.checkStatus).toBe("unavailable");
    expect(htmlRowData(withOutput("morphise_pages.html_render", input, { output: "Page layout check: bypassed" }))?.checkStatus).toBe("bypassed");
    expect(htmlRowData(withOutput("chat_polish.html_render", input, { output: "Shown." }))?.checkStatus).toBeUndefined();
  });
  it("reads finished calls from Claude and Codex, and skips running, failed and other tools", () => {
    const page = { title: " Chart ", html: "<p>x</p>" };
    expect(htmlRowData(call("mcp__chat_polish__html_render", page))).toEqual({ title: "Chart", html: "<p>x</p>" });
    expect(htmlRowData(call("chat_polish.html_render", { html: "<p>x</p>" }))).toEqual({ title: "Page", html: "<p>x</p>" });
    expect(htmlRowData(call("chat_polish.html_render", page, { status: "running" }))).toBeUndefined();
    expect(htmlRowData(call("chat_polish.html_render", page, { status: "failed" }))).toBeUndefined();
    expect(htmlRowData(withOutput("chat_polish.html_render", page, { isError: true }))).toBeUndefined();
    expect(htmlRowData(call("mcp__other__html_render", page))).toBeUndefined();
    // An MCP bridge may add an alias suffix; a host may publish the label instead of the name.
    expect(htmlRowData(call("mcp_chat_polish__html_render_53e28128e555", page))).toEqual({ title: "Chart", html: "<p>x</p>" });
    expect(htmlRowData(call("chat_polish / html_render", page))).toEqual({ title: "Chart", html: "<p>x</p>" });
    expect(htmlRowData(call("chat_polish / html_preview", page))).toBeUndefined();
  });

  it("reads the page's heights back from the call's output in either provider's shape", () => {
    const page = { title: "Chart", html: "<p>x</p>" };
    const line = heightsLine([[360, 900], [700, 500], [1000, 400]]);
    const heights = [[360, 900], [700, 500], [1000, 400]];
    // Claude keeps the answer's text as `output`; Codex keeps the MCP result.
    expect(htmlRowData(withOutput("mcp__chat_polish__html_render", page, { output: `Shown to the reader.\n\n${line}` }))?.heights).toEqual(heights);
    expect(htmlRowData(withOutput("chat_polish.html_render", page, { content: [{ type: "text", text: `Shown.\n\n${line}` }] }))?.heights).toEqual(heights);
    expect(htmlRowData(withOutput("chat_polish.html_render", page, { output: "Shown." }))).not.toHaveProperty("heights");
  });

  it("names the stored copy of a page Paseo cut to fit the timeline, or null when there is none", () => {
    const cut = { title: "Chart", html: "<p>xx…[truncated 82.1 KB]" };
    const id = "a".repeat(64);
    expect(htmlRowData(withOutput("chat_polish.html_render", cut, { output: `Shown.\n\n${pageIdLine(id)}` }))?.stored).toBe(id);
    expect(htmlRowData(withOutput("chat_polish.html_render", cut, { output: "Shown." }))?.stored).toBeNull();
    expect(htmlRowData(withOutput("chat_polish.html_render", { title: "Chart", html: "<p>x</p>" }, { output: pageIdLine(id) }))).not.toHaveProperty("stored");
  });

  it("loads a page published from a preview by its page id, since the call carries no html", () => {
    const id = "c".repeat(64);
    const input = { title: " Report ", preview: "d".repeat(64) };
    expect(htmlRowData(withOutput("morphise_pages.html_render", input, { content: [{ type: "text", text: `Shown.\n\n${pageIdLine(id)}` }] }))).toEqual({ title: "Report", html: "", stored: id, id });
    // Without a page id there is nothing to load, so the call stays a tool row.
    expect(htmlRowData(withOutput("morphise_pages.html_render", input, { output: "Shown." }))).toBeUndefined();
  });
});

describe("page ids and updates", () => {
  it("carries the page's own id, and marks the page it replaces so that row shows Updated below", () => {
    const first = "a".repeat(64);
    const second = "b".repeat(64);
    const row = htmlRowData(withOutput("chat_polish.html_render", { title: "v2", html: "<p>2</p>" }, { output: `Shown.\n\n${pageIdLine(second)}\n\nReplaces: ${first}` }));
    expect(row).toMatchObject({ id: second, replaces: first });
    expect(isReplaced(first)).toBe(true);
    expect(isReplaced(second)).toBe(false);
    expect(isReplaced(undefined)).toBe(false);
  });
});
