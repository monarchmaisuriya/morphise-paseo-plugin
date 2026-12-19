import { describe, expect, it } from "vitest";
import { tasksRoute } from "./task-navigation";

describe("standalone Tasks routing", () => {
  it("accepts every old Tasks route and its list", () => {
    expect(tasksRoute({ view: "tasks" })).toBe("board");
    expect(tasksRoute({ view: "board" })).toBe("board");
    expect(tasksRoute({ tab: "today" })).toBe("today");
    expect(tasksRoute({ view: "archived" })).toBe("archived");
    expect(tasksRoute({}, "board")).toBe("board");
    expect(tasksRoute({ view: "agents" })).toBeNull();
  });
});
