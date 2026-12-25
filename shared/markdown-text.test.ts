import { describe, expect, it } from "vitest";
import { cutMarkdown, flattenMarkdown, inlineParts, plainLine } from "./markdown-text";

describe("flattenMarkdown", () => {
  it("makes one line without block marks, and keeps headings bold", () => {
    expect(flattenMarkdown("## Done\n\n**Bottom line:** it works.\n\n- one\n- [x] two\n1. three\n> quoted", 200)).toBe("**Done** **Bottom line:** it works. one two three quoted");
  });
  it("leaves out code blocks, tables and rules, unless nothing else is there", () => {
    expect(flattenMarkdown("Before\n```ts\nconst a = 1;\n```\n| a | b |\n| --- | --- |\n| 1 | 2 |\n---\nAfter", 200)).toBe("Before After");
    expect(flattenMarkdown("```\nnpm test\n```", 200)).toBe("npm test");
  });
  it("cuts long text", () => { expect(flattenMarkdown("a".repeat(50), 10)).toBe(`${"a".repeat(9)}…`); });
});

describe("inlineParts", () => {
  it("reads bold, code, links and struck text", () => {
    expect(inlineParts("**Bottom line:** run `npm test`, see [the *docs*](https://a.b/c) and ~~old~~ *new*")).toEqual([
      { text: "Bottom line:", bold: true }, { text: " run " }, { text: "npm test", code: true }, { text: ", see the docs and old new" }]);
  });
  it("never shows a mark that a cut left open", () => {
    expect(plainLine("Done. **Bottom li…")).toBe("Done. Bottom li…");
    expect(plainLine("Run `npm te…")).toBe("Run npm te…");
    expect(plainLine("## Heading **Bold:** x")).toBe("Heading Bold: x");
  });
  it("leaves names, sums and globs alone", () => {
    for (const text of ["snake_case_name and __init__.py", "2 * 3 * 4", "src/*.ts and lib/*.ts", "a [x] b", "1-a, 2-b"]) expect(plainLine(text)).toBe(text);
  });
  it("reads a long run of marks quickly", () => {
    const start = Date.now();
    for (const mark of ["*", "`", "[", "**a", "_ a", "]("]) plainLine(mark.repeat(5000));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe("cutMarkdown", () => {
  it("cuts at a line and closes an open code block", () => {
    expect(cutMarkdown("short", 100)).toBe("short");
    expect(cutMarkdown("one\ntwo\nthree four", 12)).toBe("one\ntwo\n\n…");
    expect(cutMarkdown("```\naaaa\nbbbb\ncccc\n```", 12)).toBe("```\naaaa\n```\n\n…");
  });
});
