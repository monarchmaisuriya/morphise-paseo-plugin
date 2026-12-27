import { expect, it } from "vitest";
import { bottomSectionSettings, SIDEBAR_DESIGN, sidebarBottomSpace, sidebarEndClearance, sidebarPanelOrder, statusSectionSettings } from "./sidebar-sections";

it("keeps the design (Status unless chosen) and the order of its three sections on this device; how each design looks is fixed", () => {
  expect(SIDEBAR_DESIGN).toEqual({ stickyHeaders: true, headerDetails: true });
  expect(bottomSectionSettings.scope).toBe("device");
  expect(bottomSectionSettings.schema.parse({})).toEqual({ design: "status", botsVisible: true, panelOrder: null, statusOrder: ["awaiting", "ongoing", "completed"] });
  expect(bottomSectionSettings.schema.parse({ design: "classic", order: ["bots"], scrollbar: true, statusOrder: ["completed", "awaiting", "ongoing"] })).toEqual({ design: "classic", botsVisible: true, panelOrder: null, statusOrder: ["completed", "awaiting", "ongoing"] });
  expect(bottomSectionSettings.schema.safeParse({ statusOrder: ["ongoing", "ongoing", "completed"] }).success).toBe(false);
});

it("keeps independent validated section options and inherits unchanged preferences", () => {
  expect(statusSectionSettings.awaiting.schema.parse({}).options).toEqual({ groupBy: null, orderBy: null, filters: null });
  expect(statusSectionSettings.awaiting.schema.parse({ options: { groupBy: "project", orderBy: "name" } }).options).toEqual({ groupBy: "project", orderBy: "name", filters: null });
  expect(statusSectionSettings.ongoing.schema.parse({}).options).toEqual({ groupBy: null, orderBy: null, filters: null });
  expect(statusSectionSettings.completed.schema.safeParse({ options: { groupBy: "unknown" } }).success).toBe(false);
  expect(statusSectionSettings.awaiting.id).not.toBe(statusSectionSettings.ongoing.id);
});

it("keeps the default order and appends sections other plugins add", () => {
  expect(sidebarPanelOrder()).toEqual(["main", "reminders", "bots", "quick-chats", "steps"]);
  expect(sidebarPanelOrder(null, ["quick-chats", "bots"], ["future"])).toEqual(["main", "reminders", "bots", "quick-chats", "steps", "future"]);
});

it("uses saved auxiliary order once each, keeps the main list first and appends new sections", () => {
  expect(sidebarPanelOrder(["quick-chats", "bots", "quick-chats", "unknown", "main"], [], ["future"])).toEqual(["main", "quick-chats", "bots", "reminders", "steps", "future"]);
  const stored = bottomSectionSettings.schema.parse({ botsVisible: false, panelOrder: ["quick-chats", "bots"] });
  expect(stored).toMatchObject({ botsVisible: false, panelOrder: ["quick-chats", "bots"] });
  expect(bottomSectionSettings.schema.safeParse({ panelOrder: ["unknown"] }).success).toBe(false);
});

it("runs the native phone sidebar view under Paseo's floating controls, with room at its end; desktop and web unchanged", () => {
  expect([sidebarBottomSpace(true, true), sidebarEndClearance(true, "ios")]).toEqual([0, 0]);
  expect([sidebarBottomSpace(true, true), sidebarEndClearance(true, "android")]).toEqual([0, 72]);
  expect([sidebarBottomSpace(true, false), sidebarEndClearance(true, "web")]).toEqual([72, 0]);
  expect([sidebarBottomSpace(false, false), sidebarEndClearance(false, "web")]).toEqual([8, 0]);
  expect([sidebarBottomSpace(false, true), sidebarEndClearance(false, "ios")]).toEqual([8, 0]);
});
