import { describe, expect, it } from "vitest";
import { MAX_NOTE_LENGTH, NOTE_KEY, notePatch, notesLabel, openingScope, projectNotesSettings, readNote, withProjectNote } from "./notes";

describe("chat notes", () => {
  it("reads the note from chat metadata and treats anything else as no note", () => {
    expect(readNote({ [NOTE_KEY]: "check the flaky test" })).toBe("check the flaky test");
    expect(readNote({})).toBe("");
    expect(readNote(null)).toBe("");
    expect(readNote({ [NOTE_KEY]: 42 })).toBe("");
  });

  it("removes the key for a blank note instead of storing whitespace", () => {
    expect(notePatch("todo")).toEqual({ [NOTE_KEY]: "todo" });
    expect(notePatch("  \n ")).toEqual({ [NOTE_KEY]: null });
  });

  it("refuses a note over the limit rather than cutting it", () => {
    expect(() => notePatch("x".repeat(MAX_NOTE_LENGTH + 1))).toThrow(`A note can be at most ${MAX_NOTE_LENGTH} characters`);
    expect(notePatch("x".repeat(MAX_NOTE_LENGTH))[NOTE_KEY]).toHaveLength(MAX_NOTE_LENGTH);
  });
});

describe("project notes", () => {
  it("sets, replaces and removes one project's note, leaving the others", () => {
    const start = projectNotesSettings.schema.parse({});
    const one = withProjectNote(start, "p1", "# Run it\n`npm test`");
    expect(one.notes).toEqual({ p1: "# Run it\n`npm test`" });
    const two = withProjectNote(one, "p2", "links");
    expect(withProjectNote(two, "p1", "  ").notes).toEqual({ p2: "links" });
    expect(() => withProjectNote(two, "p1", "x".repeat(MAX_NOTE_LENGTH + 1))).toThrow();
  });

  it("reads a broken document as no notes instead of failing", () => {
    expect(projectNotesSettings.schema.parse({ notes: "nope" }).notes).toEqual({});
  });
});

describe("notes pill", () => {
  const none = { project: "", workspace: "", chat: "" };
  it("opens on the narrowest scope with a note, else the chat", () => {
    expect(openingScope(none)).toBe("chat");
    expect(openingScope({ ...none, project: "p" })).toBe("project");
    expect(openingScope({ ...none, project: "p", workspace: "w" })).toBe("workspace");
    expect(openingScope({ project: "p", workspace: "w", chat: "c" })).toBe("chat");
  });

  it("counts the scopes that have a note in its label", () => {
    expect(notesLabel(none)).toBe("Notes");
    expect(notesLabel({ ...none, workspace: "w", chat: " c " })).toBe("Notes · 2");
    expect(notesLabel({ ...none, chat: "  " })).toBe("Notes");
  });
});
