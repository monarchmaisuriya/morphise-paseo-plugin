import { expect, it } from "vitest";
import { activitiesChat } from "./activities-target";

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
