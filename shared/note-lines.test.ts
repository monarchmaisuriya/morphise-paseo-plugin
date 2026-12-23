import { describe, expect, it } from "vitest";
import { blockAt, headingLevel, noteBlocks, splitLine, splitTyped, taskLine, toggleTask } from "./note-lines";

describe("note blocks", () => {
  it("keeps one line per block, but a fenced code block and a table whole", () => {
    const lines = ["# Title", "", "```ts", "const a = 1;", "```", "| a | b |", "|---|---|", "| 1 | 2 |", "after"];
    expect(noteBlocks(lines)).toEqual([
      { start: 0, end: 0, kind: "line" },
      { start: 1, end: 1, kind: "blank" },
      { start: 2, end: 4, kind: "fence" },
      { start: 5, end: 7, kind: "table" },
      { start: 8, end: 8, kind: "line" },
    ]);
    expect(blockAt(noteBlocks(lines), 3)).toBe(2);
    expect(blockAt(noteBlocks(lines), 6)).toBe(3);
  });

  it("runs an unclosed code fence to the end of the note", () => {
    expect(noteBlocks(["```", "code"])).toEqual([{ start: 0, end: 1, kind: "fence" }]);
  });
});

describe("tasks", () => {
  it("reads a task with or without a list marker", () => {
    expect(taskLine("- [ ] write tests")).toEqual({ indent: "", marker: "- ", done: false, text: "write tests" });
    expect(taskLine("[x] task 1")).toEqual({ indent: "", marker: "", done: true, text: "task 1" });
    expect(taskLine("  1. [X] nested")).toEqual({ indent: "  ", marker: "1. ", done: true, text: "nested" });
    expect(taskLine("- plain item")).toBeNull();
  });

  it("ticks and unticks a task line and leaves other lines alone", () => {
    expect(toggleTask("- [ ] ship")).toBe("- [x] ship");
    expect(toggleTask("[x] task 1")).toBe("[ ] task 1");
    expect(toggleTask("plain")).toBe("plain");
  });
});

describe("Enter in a line", () => {
  it("continues a bullet, a numbered item and a task on the new line", () => {
    expect(splitLine("- first", 7)).toEqual(["- first", "- "]);
    expect(splitLine("3. third", 8)).toEqual(["3. third", "4. "]);
    expect(splitLine("- [x] done", 10)).toEqual(["- [x] done", "- [ ] "]);
    expect(splitLine("[ ] task 1", 10)).toEqual(["[ ] task 1", "[ ] "]);
  });

  it("carries the text after the cursor into the new item", () => {
    expect(splitLine("- one two", 5)).toEqual(["- one", "- two"]);
  });

  it("ends the list on an empty item, and splits plain text as typed", () => {
    expect(splitLine("- ", 2)).toEqual(["", ""]);
    expect(splitLine("- [ ] ", 6)).toEqual(["", ""]);
    expect(splitLine("hello world", 5)).toEqual(["hello", " world"]);
  });
});

it("reads a heading's level", () => {
  expect(headingLevel("## Left to do")).toBe(2);
  expect(headingLevel("#hashtag")).toBe(0);
  expect(headingLevel("text")).toBe(0);
});

describe("Return typed on a phone keyboard", () => {
  it("splits the line where the newline landed, continuing a list", () => {
    expect(splitTyped("- first\n")).toEqual(["- first", "- "]);
    expect(splitTyped("plain\n text")).toEqual(["plain", " text"]);
    expect(splitTyped("- \n")).toEqual(["", ""]);
  });

  it("leaves a change without a newline alone", () => {
    expect(splitTyped("just typing")).toBeNull();
  });
});
