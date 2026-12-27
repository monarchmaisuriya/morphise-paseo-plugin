import { expect, test } from "vitest";
import { buildBrief, stepsAreCurrent } from "./chat-brief";
import { readSteps } from "./steps";

test("own plugin task snapshot is read and remains bound to its original request", () => {
  const row = { type: "plugin", pluginId: "morphise", kind: "steps-card", version: 1, id: "snapshot", data: { steps: [{ text: "Verify", status: "in_progress" }], source: { requestId: "first", requestAt: "2026-12-27T10:00:00Z", request: "First request", turnId: "turn-1" } } };
  expect(readSteps(row)).toEqual([{ text: "Verify", status: "in_progress" }]);
  expect(readSteps({ ...row, pluginId: "other-plugin" })).toBeNull();
  const brief = buildBrief({ id: "chat", parentAgentId: null, title: null }, [
    { turnId: "turn-1", timestamp: "2026-12-27T10:00:00Z", item: { type: "user_message", text: "First request", messageId: "first" } },
    { turnId: "turn-2", timestamp: "2026-12-27T11:00:00Z", item: { type: "user_message", text: "Second request", messageId: "second" } },
    { turnId: "turn-2", timestamp: "2026-12-27T11:00:01Z", item: row },
  ], { running: true, outcome: null, since: null, permissions: [] }, new Map(), 0);
  expect(brief.stepsSource?.requestId).toBe("first");
  expect(stepsAreCurrent(brief)).toBe(false);
});

test("a prior request's running task cannot claim a later request's failed command", () => {
  const snapshot = (requestId: string, status: string) => ({ type: "plugin", pluginId: "morphise", kind: "steps-card", version: 1, id: requestId, data: { steps: [{ text: "Verify", status }], source: { requestId, requestAt: null, request: requestId, turnId: requestId } } });
  const brief = buildBrief({ id: "chat", parentAgentId: null, title: null }, [
    { turnId: "a", item: { type: "user_message", text: "A", messageId: "a" } },
    { turnId: "a", item: snapshot("a", "in_progress") },
    { turnId: "b", item: { type: "user_message", text: "B", messageId: "b" } },
    { turnId: "b", item: { type: "tool_call", name: "shell", callId: "failure", status: "failed", detail: { type: "shell", command: "npm test", exitCode: 1, output: "failed" } } },
    { turnId: "b", item: snapshot("b", "pending") },
  ], { running: true, outcome: null, since: null, permissions: [] }, new Map(), 0);
  expect(brief.failed[0]?.stepIndex).toBeNull();
});
