import { expect, it } from "vitest";
import { bottomSectionOrder, bottomSectionSettings, moveBottomSection, moveSidebarPanel, sidebarBottomSpace, sidebarPanelOrder, statusSectionSettings } from "./sidebar-sections";

it("defaults to Classic and retains an explicit panel layout independently of legacy order", () => {
  const defaults = bottomSectionSettings.schema.parse({});
  expect(defaults).toMatchObject({ design: "classic", panelOrder: null, statusOrder: ["awaiting", "ongoing", "completed"] });
  expect(bottomSectionSettings.schema.parse({ panelOrder: ["steps", "main", "reminders"] })).toMatchObject({ panelOrder: ["steps", "main", "reminders"] });
  expect(bottomSectionSettings.schema.safeParse({ panelOrder: ["main", "main"] }).success).toBe(false);
  expect(bottomSectionSettings.schema.safeParse({ panelOrder: ["bad/id"] }).success).toBe(false);
  expect(bottomSectionSettings.schema.safeParse({ statusOrder: ["ongoing", "ongoing", "completed"] }).success).toBe(false);
});

it("keeps independent validated section options and inherits unchanged preferences", () => {
  expect(statusSectionSettings.awaiting.schema.parse({}).options).toEqual({ groupBy: null, orderBy: null, filters: null });
  expect(statusSectionSettings.awaiting.schema.parse({ options: { groupBy: "project", orderBy: "name" } }).options).toEqual({ groupBy: "project", orderBy: "name", filters: null });
  expect(statusSectionSettings.ongoing.schema.parse({}).options).toEqual({ groupBy: null, orderBy: null, filters: null });
  expect(statusSectionSettings.completed.schema.safeParse({ options: { groupBy: "unknown" } }).success).toBe(false);
  expect(statusSectionSettings.awaiting.id).not.toBe(statusSectionSettings.ongoing.id);
});

it("moves panels across the main list and keeps unavailable and newly registered sections", () => {
  expect(sidebarPanelOrder(null, ["bots", "steps"])).toEqual(["main", "reminders", "bots", "steps", "quick-chats"]);
  expect(sidebarPanelOrder(["steps", "main", "missing"], [], ["future"])).toEqual(["steps", "main", "missing", "reminders", "quick-chats", "bots", "future"]);
  expect(moveSidebarPanel(["main", "reminders", "steps"], "reminders", -1)).toEqual(["reminders", "main", "steps"]);
  expect(moveSidebarPanel(["main", "reminders"], "main", -1)).toEqual(["main", "reminders"]);
  expect(moveSidebarPanel(["main", "reminders"], "unknown", 1)).toEqual(["main", "reminders"]);
});

it("keeps saved device order and appends newly available sections", () => {
  expect(bottomSectionSettings.scope).toBe("device");
  expect(bottomSectionOrder(["bots", "quick-chats"], ["quick-chats", "bots", "reminders", "steps", "future"])).toEqual(["reminders", "bots", "quick-chats", "steps", "future"]);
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

it("always puts Reminders first, whatever order was saved, and keeps anything from moving above it", () => {
  expect(bottomSectionOrder(["quick-chats", "bots", "reminders", "steps"])).toEqual(["reminders", "quick-chats", "bots", "steps"]);
  expect(bottomSectionOrder(["steps", "reminders"], ["quick-chats", "steps"])).toEqual(["steps", "quick-chats"]);
  expect(moveBottomSection(["reminders", "bots", "steps"], "bots", -1)).toEqual(["reminders", "bots", "steps"]);
  expect(moveBottomSection(["reminders", "bots", "steps"], "reminders", 1)).toEqual(["reminders", "bots", "steps"]);
});

it("keeps the sidebar view's last rows above Paseo's floating phone controls, and the usual 8px elsewhere", () => {
  expect(sidebarBottomSpace(true)).toBe(72);
  expect(sidebarBottomSpace(false)).toBe(8);
});
