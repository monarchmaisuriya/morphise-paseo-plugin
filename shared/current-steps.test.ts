import { expect, test } from "vitest";
import { buildBrief, joinBriefs, stepsAreCurrent, offersCleanUp, type LiveState } from "./chat-brief";

const agent = { id: "chat", parentAgentId: null, title: "Example" };
const live: LiveState = { running: true, outcome: null, since: null, permissions: [] };
const old = [
  { turnId: "old", timestamp: "2026-12-25T10:00:00Z", item: { type: "user_message", text: "Port the tools", messageId: "old-request" } },
  { turnId: "old", timestamp: "2026-12-25T10:01:00Z", item: { type: "todo", items: [{ text: "Port tools", status: "in_progress" }] } },
];

test("a later empty task snapshot clears a stored list instead of resurrecting it", () => {
  const earlier = buildBrief(agent, old, live, new Map(), 0);
  const newer = buildBrief(agent, [
    { turnId: "new", timestamp: "2026-12-25T11:00:00Z", item: { type: "user_message", text: "New work", messageId: "new-request" } },
    { turnId: "new", timestamp: "2026-12-25T11:01:00Z", item: { type: "todo", items: [] } },
  ], live, new Map(), 0);
  expect(joinBriefs(earlier, newer).steps).toEqual([]);
});

test("carried tasks retain their original request instead of becoming the latest request's plan", () => {
  const earlier = buildBrief(agent, old, live, new Map(), 0);
  const newer = buildBrief(agent, [{ turnId: "new", timestamp: "2026-12-25T11:00:00Z", item: { type: "user_message", text: "Fix a different problem", messageId: "new-request" } }], live, new Map(), 0);
  expect(joinBriefs(earlier, newer)).toMatchObject({
    steps: [{ text: "Port tools", status: "in_progress" }],
    stepsSource: { at: "2026-12-25T10:01:00Z", turnId: "old", requestAt: "2026-12-25T10:00:00Z", request: "Port the tools" },
  });
});

test("a second request in the same running turn does not inherit task freshness", () => {
  const brief = buildBrief(agent, [...old, { turnId: "old", timestamp: "2026-12-25T11:00:00Z", item: { type: "user_message", text: "Different request", messageId: "new-request" } }], live, new Map(), 0);
  expect(stepsAreCurrent(brief)).toBe(false);
});

test("cancelled tasks are terminal but do not become completed tasks", () => {
  const brief = buildBrief(agent, [{ ...old[0] }, { turnId: "old", timestamp: "2026-12-25T10:01:00Z", item: { type: "todo", items: [{ text: "Dropped option", status: "cancelled" }] } }], { ...live, running: false, outcome: "completed" }, new Map(), 0);
  expect(brief.steps).toEqual([{ text: "Dropped option", status: "cancelled" }]);
  expect(offersCleanUp({ brief, members: [], helper: false })).toBe(true);
});

test("different requests with equal timestamps cannot share task freshness", () => {
  const brief = buildBrief(agent, [old[0]!, old[1]!, { turnId: "new", timestamp: "2026-12-25T10:00:00Z", item: { type: "user_message", text: "Another request", messageId: "other-request" } }], live, new Map(), 0);
  expect(stepsAreCurrent(brief)).toBe(false);
});

test("a source request identity confirms a list without treating its timestamp as identity", () => {
  const brief = buildBrief(agent, old, live, new Map(), 0);
  expect(stepsAreCurrent(brief)).toBe(true);
});
