import { expect, it } from "vitest";
import { bottomSectionOrder, bottomSectionSettings, moveBottomSection } from "./sidebar-sections";

it("keeps saved device order and appends newly available sections", () => {
  expect(bottomSectionSettings.scope).toBe("device");
  expect(bottomSectionOrder(["bots", "quick-chats"], ["quick-chats", "bots", "reminders", "steps", "future"])).toEqual(["bots", "quick-chats", "reminders", "steps", "future"]);
  expect(bottomSectionOrder(["missing", "bots"], ["bots", "steps"])).toEqual(["bots", "steps"]);
  expect(bottomSectionSettings.schema.safeParse({ order: ["bots", "bots"] }).success).toBe(false);
  expect(bottomSectionSettings.schema.safeParse({ order: ["bad/id"] }).success).toBe(false);
});

it("moves one section without losing peers and stops at boundaries", () => {
  expect(moveBottomSection(["quick-chats", "bots", "steps"], "bots", -1)).toEqual(["bots", "quick-chats", "steps"]);
  expect(moveBottomSection(["quick-chats", "bots", "steps"], "bots", 1)).toEqual(["quick-chats", "steps", "bots"]);
  expect(moveBottomSection(["bots", "steps"], "bots", -1)).toEqual(["bots", "steps"]);
  expect(moveBottomSection(["bots", "steps"], "steps", 1)).toEqual(["bots", "steps"]);
});
