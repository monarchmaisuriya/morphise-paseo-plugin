import { expect, it } from "vitest";
import { jiraDescriptionMarkdown } from "./jira-description";

it("preserves Jira paragraphs, headings, emphasis and list boundaries", () => {
  expect(jiraDescriptionMarkdown({ type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Issue" }] }, { type: "paragraph", content: [{ type: "text", text: "First", marks: [{ type: "strong" }] }] }, { type: "paragraph", content: [{ type: "text", text: "Second" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Check" }] }] }] }] })).toBe("## Issue\n\n**First**\n\nSecond\n\n- Check");
});

it("escapes literal Markdown and refuses active link schemes and remote media", () => {
  expect(jiraDescriptionMarkdown({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "<script>*literal*", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }, { type: "mediaSingle", content: [{ type: "media", attrs: { url: "https://example.com/private.png" } }] }] })).toBe("\\<script\\>\\*literal\\*\n\n[Attachment: open in Jira]");
});

it("handles empty content and preserves code delimiters safely", () => {
  expect(jiraDescriptionMarkdown(null)).toBe("");
  expect(jiraDescriptionMarkdown({ type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: "const value = `code`;" }] })).toBe("```ts\nconst value = `code`;\n```");
});

it("preserves nested lists and prevents a URL from breaking its Markdown destination", () => {
  expect(jiraDescriptionMarkdown({ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Parent" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Child" }] }] }] }] }] })).toBe("- Parent\n  \n  - Child");
  expect(jiraDescriptionMarkdown({ type: "text", text: "Safe", marks: [{ type: "link", attrs: { href: "https://example.com/a)b[1]" } }] })).toBe("[Safe](https://example.com/a\\)b\\[1\\])");
  expect(jiraDescriptionMarkdown({ type: "extension" })).toBe("[Unsupported Jira content]");
});

it("uses a longer code fence and makes multiline table cells readable", () => {
  expect(jiraDescriptionMarkdown({ type: "codeBlock", content: [{ type: "text", text: "```\ncode" }] })).toBe("````\n```\ncode\n````");
  expect(jiraDescriptionMarkdown({ type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Name" }] }] }] }, { type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }, { type: "paragraph", content: [{ type: "text", text: "Two" }] }] }] }] })).toBe("| Name |\n| --- |\n| One Two |");
});

it("keeps literal image and HTML syntax escaped for the Markdown renderer", () => {
  expect(jiraDescriptionMarkdown('![image](https://example.com/pixel.png) <img src="https://example.com/pixel.png">')).toBe('\\!\\[image\\](https://example\\.com/pixel\\.png) \\<img src="https://example\\.com/pixel\\.png"\\>');
});

it("replaces media placeholders only when an attachment list is available", () => {
  expect(jiraDescriptionMarkdown({ type: "mediaSingle", content: [{ type: "media" }] }, true)).toBe("");
  expect(jiraDescriptionMarkdown({ type: "mediaSingle", content: [{ type: "media" }] }, false)).toBe("[Attachment: open in Jira]");
});

it("preserves literal entity references in prose and link query values", () => {
  expect(jiraDescriptionMarkdown({ type: "text", text: "&copy; &#65;" })).toBe("\\&copy; \\&\\#65;");
  expect(jiraDescriptionMarkdown({ type: "text", text: "Query", marks: [{ type: "link", attrs: { href: "https://example.com/?value=&copy;&other=2" } }] })).toBe("[Query](https://example.com/?value=\\&copy;\\&other=2)");
  expect(jiraDescriptionMarkdown({ type: "text", text: "Query", marks: [{ type: "link", attrs: { href: "https://example.com/?a=1&copy;=2" } }] })).toBe("[Query](https://example.com/?a=1\\&copy;=2)");
});
