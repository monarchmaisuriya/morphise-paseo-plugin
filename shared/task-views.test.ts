import { expect, it } from "vitest";
import { taskCriteriaSchema, taskViewsSettings, taskViewScope } from "./task-views";

it("keeps saved view defaults bounded and isolates hosts and Jira connections", () => {
  expect(taskViewsSettings.schema.parse({})).toEqual({ filters: [], favourites: [] });
  expect(taskCriteriaSchema.parse({ source: "github" })).toEqual({ source: "github", text: "", githubKind: "pr", githubState: "open", jiraTab: "assigned", sprint: false });
  expect(taskViewScope("a", "site-a")).not.toBe(taskViewScope("a", "site-b"));
  expect(taskViewScope("a", "site-a")).not.toBe(taskViewScope("b", "site-a"));
  expect(taskCriteriaSchema.safeParse({ source: "github", text: "x".repeat(201) }).success).toBe(false);
});
