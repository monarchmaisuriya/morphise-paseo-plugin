import { describe, expect, it } from "vitest";
import { claimQuickChatStart } from "./quick-chat-start";

describe("Quick Chat start links", () => {
  it("starts once per token from this copy, and never for an old, foreign or missing token", () => {
    const seen = new Set<string>();
    expect(claimQuickChatStart({ start: "abc.1" }, "abc", seen)).toBe(true);
    expect(claimQuickChatStart({ start: "abc.1" }, "abc", seen)).toBe(false);
    expect(claimQuickChatStart({ start: "xyz.1" }, "abc", seen)).toBe(false);
    expect(claimQuickChatStart({}, "abc", seen)).toBe(false);
    expect(claimQuickChatStart({ start: "abc.2" }, "abc", seen)).toBe(true);
  });
});
