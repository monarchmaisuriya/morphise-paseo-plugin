import { describe, expect, it } from "vitest";
import { dropIndex, moveTab, tabOrder, workbenchLast, workbenchViewParam } from "./workbench-tabs";

describe("Workbench tab order", () => {
  it("starts with Tasks where Agents was, and keeps a saved order, dropping unknown names and adding missing views", () => {
    expect(tabOrder([])).toEqual(["tasks", "activity", "bookmarks"]);
    expect(tabOrder(["bookmarks", "tasks"])).toEqual(["bookmarks", "tasks", "activity"]);
    expect(tabOrder(["agents", "activity", "activity", "calendar"])).toEqual(["activity", "tasks", "bookmarks"]);
  });

  it("moves one tab to a new place and leaves the others in order", () => {
    expect(moveTab(["tasks", "activity", "bookmarks"], "tasks", 2)).toEqual(["activity", "bookmarks", "tasks"]);
    expect(moveTab(["tasks", "activity", "bookmarks"], "bookmarks", 0)).toEqual(["bookmarks", "tasks", "activity"]);
    expect(moveTab(["tasks", "activity"], "tasks", 9)).toEqual(["activity", "tasks"]);
    expect(moveTab(["tasks", "activity"], "missing" as "tasks", 0)).toEqual(["tasks", "activity"]);
  });

  it("drops a tab before the first other tab whose middle the pointer has not passed", () => {
    const spans = [{ view: "tasks", start: 0, size: 80 }, { view: "activity", start: 80, size: 90 }, { view: "bookmarks", start: 170, size: 100 }];
    expect(dropIndex(spans, "tasks", 40)).toBe(0);
    expect(dropIndex(spans, "tasks", 130)).toBe(1);
    expect(dropIndex(spans, "tasks", 260)).toBe(2);
    expect(dropIndex(spans, "bookmarks", 10)).toBe(0);
  });
});

describe("Workbench links", () => {
  it("opens Tasks for its lists and old screens, and the view used last for the removed Agents view", () => {
    for (const name of ["tasks", "board", "today", "archived"]) expect(workbenchViewParam(name)).toBe("tasks");
    expect(workbenchViewParam("bookmarks")).toBe("bookmarks");
    expect(workbenchViewParam("agents")).toBeNull();
    expect(workbenchViewParam("waiting")).toBeNull();
  });

  it("restores the view used last, with removed views opening Tasks", () => {
    expect(workbenchLast("bookmarks", true)).toBe("bookmarks");
    expect(workbenchLast("activity", true)).toBe("activity");
    expect(workbenchLast("activity", false)).toBe("tasks");
    for (const removed of ["agents", "calendar", "tasks"]) expect(workbenchLast(removed, true)).toBe("tasks");
  });
});
