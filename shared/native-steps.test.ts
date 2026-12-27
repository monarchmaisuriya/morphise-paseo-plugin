import { expect, test } from "vitest";
import { latestSteps, readSteps } from "./steps";

test("completed native task writes replace snapshots and preserve cancellation", () => {
  expect(readSteps({ type: "tool_call", name: "todowrite", status: "completed", detail: { type: "unknown", input: { todos: [{ content: "Verify current work", status: "in_progress" }, { content: "Dropped option", status: "cancelled" }] } } })).toEqual([
    { text: "Verify current work", status: "in_progress" },
    { text: "Dropped option", status: "cancelled" },
  ]);
});

test("failed and running native task writes do not replace committed tasks", () => {
  expect(latestSteps([
    { item: { type: "todo", items: [{ text: "Current", status: "pending" }] } },
    { item: { type: "tool_call", name: "todowrite", status: "failed", detail: { type: "unknown", input: { todos: [] } } } },
    { item: { type: "tool_call", name: "todowrite", status: "running", detail: { type: "unknown", input: { todos: [] } } } },
  ])).toEqual([{ text: "Current", status: "pending" }]);
});

test("native empty clears and equal timestamps still follow conversation order", () => {
  expect(latestSteps([
    { timestamp: "2026-12-25T10:00:00Z", item: { type: "todo", items: [{ text: "Old", status: "in_progress" }] } },
    { timestamp: "2026-12-25T10:00:00Z", item: { type: "tool_call", name: "todowrite", status: "completed", detail: { type: "unknown", input: { todos: [] } } } },
  ])).toEqual([]);
});

test("malformed native lists are not partially reported as an authoritative snapshot", () => {
  expect(readSteps({ type: "tool_call", name: "todowrite", status: "completed", detail: { type: "unknown", input: { todos: [{ content: "Visible", status: "pending" }, { content: "Broken", status: "invented" }] } } })).toBeNull();
});
