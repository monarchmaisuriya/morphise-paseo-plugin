import { expect, it } from "vitest";
import { callHistory, providerCall, recentCalls, actionLine, currentActivity, activitiesChat, latestAction, pastTurns, shownPrs, shownSteps } from "./activities-target";

const tab = (id: string, paneId: string, panelId: string, agentId?: string) => ({ id, paneId, panelId, params: agentId ? { agentId } : {}, locations: ["workspace"] as const, title: id, modified: false });

it("follows the chat in the focused pane", () => {
  const state = { panes: [{ id: "p1", kind: "main", tabIds: ["a", "b"], activeTabId: "b" }, { id: "x", kind: "explorer", tabIds: ["act"], activeTabId: "act" }], tabs: [tab("a", "p1", "paseo/agent", "chat-a"), tab("b", "p1", "paseo/agent", "chat-b"), tab("act", "x", "morphise/activities")], focusedPaneId: "p1", focusedTabId: "b", explorer: { visible: true } };
  expect(activitiesChat(state as never, null)).toBe("chat-b");
});

it("keeps the last chat while a non-chat tab, such as a file, has focus", () => {
  const state = { panes: [{ id: "p1", kind: "main", tabIds: ["a", "f"], activeTabId: "f" }], tabs: [tab("a", "p1", "paseo/agent", "chat-a"), tab("f", "p1", "paseo/file")], focusedPaneId: "p1", focusedTabId: "f", explorer: { visible: true } };
  expect(activitiesChat(state as never, "chat-a")).toBe("chat-a");
});

it("falls back to the focused pane's last chat tab, then any chat tab, then nothing", () => {
  const files = { panes: [{ id: "p1", kind: "main", tabIds: ["a", "f"], activeTabId: "f" }], tabs: [tab("a", "p1", "paseo/agent", "chat-a"), tab("f", "p1", "paseo/file")], focusedPaneId: "p1", focusedTabId: "f", explorer: { visible: true } };
  expect(activitiesChat(files as never, null)).toBe("chat-a");
  expect(activitiesChat(files as never, "closed-chat")).toBe("chat-a");
  const none = { panes: [{ id: "p1", kind: "main", tabIds: ["f"], activeTabId: "f" }], tabs: [tab("f", "p1", "paseo/file")], focusedPaneId: "p1", focusedTabId: "f", explorer: { visible: true } };
  expect(activitiesChat(none as never, null)).toBeNull();
});

it("shows a long plan around the step under way, and all of it when asked", async () => {
  const steps = Array.from({ length: 20 }, (_, index) => ({ status: index < 12 ? "completed" : index === 12 ? "in_progress" : "pending" }));
  expect(shownSteps(steps, false).map(({ index }) => index)).toEqual([11, 12, 13, 14, 15, 16]);
  expect(shownSteps(steps, true)).toHaveLength(20);
  const done = steps.map(() => ({ status: "completed" }));
  expect(shownSteps(done, false).map(({ index }) => index)).toEqual([14, 15, 16, 17, 18, 19]);
  expect(shownSteps(steps.slice(0, 4), false)).toHaveLength(4);
  // A step that holds a failure is listed even when the fold would leave it out, in the list's own order.
  expect(shownSteps(steps, false, [2, 14]).map(({ index }) => index)).toEqual([2, 11, 12, 13, 14, 15, 16]);
});

it("says what a tool call does in one line, and nothing for other items", () => {
  const call = (status: string, detail: object, name = "Tool") => actionLine({ type: "tool_call", name, status, detail });
  expect(call("running", { type: "shell", command: "cd /w && npm test" })).toBe("Running npm test");
  expect(call("completed", { type: "read", filePath: "/w/server/api.ts" })).toBe("Read api.ts");
  expect(call("running", { type: "unknown" }, "Lookup")).toBeNull();
  expect(call("running", { type: "unknown" }, "paseo_morphise_steps_update")).toBeNull();
  // A call whose input is still being written has nothing to name yet.
  expect(call("running", { type: "shell", command: "" })).toBe("Running a command");
  expect(call("completed", { type: "read", filePath: "" })).toBe("Read a file");
  expect(call("running", { type: "search", query: "" })).toBe("Searching");
  expect(actionLine({ type: "assistant_message", text: "Hi" })).toBeNull();
});

it("leaves the running turn out of the history until it ends", () => {
  const activity = [{ turnId: "new" }, { turnId: "old" }] as never;
  expect((["working", "waiting", "done", "failed"] as const).map((state) => pastTurns({ state, activity }).length)).toEqual([1, 1, 2, 2]);
});

it("keeps the complete safe command and file path for expanded activity", () => {
  const command = "cd /workspace/project && /opt/local/python3 -I -B licence-container.py";
  expect(currentActivity({ type: "tool_call", name: "shell", status: "running", detail: { type: "shell", command } })).toMatchObject({ detail: command });
  expect(currentActivity({ type: "tool_call", name: "read", status: "running", detail: { type: "read", filePath: "/workspace/project/config.json" } })).toEqual({ label: "Reading config.json", detail: "/workspace/project/config.json" });
});

it("shows every open pull request and the newest five finished ones, newest first", () => {
  const prs = Array.from({ length: 9 }, (_, index) => ({ number: index + 1 })) as never as Parameters<typeof shownPrs>[0];
  const finished = (pr: { number: number }) => pr.number !== 2;
  expect(shownPrs(prs, finished, false).map((pr) => pr.number)).toEqual([2, 9, 8, 7, 6, 5]);
  expect(shownPrs(prs, finished, true)).toHaveLength(9);
});

it("finds the call under way in a chat that was already working, but not one from before the last prompt", () => {
  const call = { item: { type: "tool_call", name: "Bash", status: "running", detail: { type: "shell", command: "npm run build" } } };
  const said = { item: { type: "assistant_message", text: "Building." } };
  const asked = { item: { type: "user_message", text: "Build it" } };
  expect(latestAction([asked, call, said])).toBe("Running npm run build");
  expect(latestAction([call, asked, said])).toBeNull();
  expect(latestAction([asked, call, { item: { type: "tool_call", name: "paseo_morphise_steps_update", status: "running", detail: { type: "unknown" } } }])).toBeNull();
  expect(latestAction([])).toBeNull();
});

it("summarizes retained calls by ID and surfaces failures before the newest successes", () => {
  const call = (callId: string, status: string) => providerCall({ type: "tool_call", callId, status, detail: { type: "sub_agent", subAgentType: "Review" } })!;
  expect(call("a", "unknown-state").status).toBe("unknown");
  expect(call(" ", "running")).toBeNull();
  const history = recentCalls([call("old", "running"), call("bad", "failed")], Array.from({ length: 49 }, (_, i) => call(String(i), "completed")));
  const mixed = callHistory(history);
  expect(mixed.summary).toBe("1 failed · 49 more");
  expect(mixed.rows[0].id).toBe("bad");
  expect(mixed.rows[1].id).toBe("48");
  const updated = callHistory(recentCalls(history, [call("bad", "completed")]));
  expect(updated.summary).toBe("50 completed");
  expect(updated.completed).toBe(true);
});
