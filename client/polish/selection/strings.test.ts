import { describe, expect, it } from "vitest";
import { WORDS, say } from "./strings";

describe("selection bar words", () => {
  it("fills placeholders in English", () => {
    expect(say("hintSendAdd", { mod: "⌘" }, "en")).toBe("Enter to send · ⌘+Enter to add");
    expect(say("hintSendAdd", { mod: "Ctrl" }, "en")).toBe("Enter to send · Ctrl+Enter to add");
  });

  it("ships only English words without long dashes", () => {
    expect(Object.keys(WORDS)).toEqual(["en"]);
    for (const words of Object.values(WORDS)) for (const text of Object.values(words)) expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});
