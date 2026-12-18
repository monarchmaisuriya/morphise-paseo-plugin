import { describe, expect, it } from "vitest";
import { tasksRoute, workbenchLast } from "./task-navigation";

describe("standalone Tasks routing", () => {
  it("accepts every old Tasks route and its list", () => {
    expect(tasksRoute({ view: "tasks" })).toBe("board");
    expect(tasksRoute({ view: "board" })).toBe("board");
    expect(tasksRoute({ tab: "today" })).toBe("today");
    expect(tasksRoute({ view: "archived" })).toBe("archived");
    expect(tasksRoute({}, "board")).toBe("board");
    expect(tasksRoute({ view: "agents" })).toBeNull();
  });
  it("never restores the removed Workbench Tasks or Calendar tab", () => {
    expect(workbenchLast("tasks", true, true)).toBe("agents");
    expect(workbenchLast("tasks", true, false)).toBe("activity");
    expect(workbenchLast("tasks", false, false)).toBe("bookmarks");
    expect(workbenchLast("calendar", true, true)).toBe("agents");
    expect(workbenchLast("calendar", false, false)).toBe("bookmarks");
  });
});
