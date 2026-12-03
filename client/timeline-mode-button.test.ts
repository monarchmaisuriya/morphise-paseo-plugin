import { expect, it } from "vitest";
import { detailWorkspaces, timelineModeButton } from "./timeline-mode-button";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

it("places conversation detail once per workspace in the header rather than the composer", () => {
  const source = readFileSync(resolve(__dirname, "sections.tsx"), "utf8");
  const section = source.slice(source.indexOf('name: "header.conversation-detail"'), source.indexOf('name: "theme"'));
  expect(section).toContain("detailWorkspaces(directory)");
  expect(section).toContain("client.addHeaderButton");
  expect(section).not.toContain("addComposerPill");
  expect(source.indexOf('name: "header.conversation-detail"')).toBeLessThan(source.indexOf('name: "tasks.surfaces"'));
});

it("covers agent-only Quick Chat workspaces without duplicate controls or agent-order churn", () => {
  expect(detailWorkspaces({ workspaces: ["normal"], agents: [{ workspaceId: "quick" }, { workspaceId: "normal" }, { workspaceId: "quick" }] })).toEqual(["normal", "quick"]);
  expect(detailWorkspaces({ workspaces: [], agents: [{ workspaceId: "quick" }] })).toEqual(["quick"]);
  expect(detailWorkspaces({ workspaces: [], agents: [] })).toEqual([]);
});

it("places Auto-fix in a workspace header picker while preserving explicit chat targets", () => {
  const source = readFileSync(resolve(__dirname, "auto-fix.register.tsx"), "utf8");
  expect(source).toContain('client.addHeaderButton({ id: "auto-fix", workspaceId');
  expect(source).toContain('kind: "menu"');
  expect(source).toContain('client.openPanel("auto-fix", { workspaceId, agentId: agent.id })');
  expect(source).not.toContain("addComposerPill");
  expect(source).toContain("includeBackground: true");
  expect(source).toContain("autoFixGitWorkspace(workspaces.get(agent.workspaceId))");
});

it("offers all conversation modes and changes only the saved mode on explicit selection", async () => {
  const chat: Record<string, unknown> = { toolCalls: "cards", polish: { timelineMode: "detailed", merge: false } };
  const button = timelineModeButton({ polish: { timelineMode: "detailed" } }, async (change) => { change(chat); });
  expect(button.label).toBe("Detailed");
  expect(button.title).toBe("Conversation detail: Detailed (active layout)");
  expect(chat).toEqual({ toolCalls: "cards", polish: { timelineMode: "detailed", merge: false } });
  expect(button.behavior.kind).toBe("menu");
  if (button.behavior.kind !== "menu") throw new Error("Expected mode menu");
  expect(button.behavior.items.map((item) => item.id)).toEqual(["custom", "simple", "standard", "detailed"]);
  expect(button.behavior.items[3]).toMatchObject({ icon: "Check" });
  expect(button.behavior.items[0]).not.toHaveProperty("icon");
  const custom = button.behavior.items[0];
  if (custom.kind !== "item" || custom.behavior.kind !== "action") throw new Error("Expected Custom action");
  await custom.behavior.onPress();
  expect(chat).toEqual({ toolCalls: "cards", polish: { merge: false } });
});

it("disables detail modes when Morphise rows are disabled", () => {
  const button = timelineModeButton({ enabled: false }, async () => { throw new Error("No preview write"); });
  expect(button.disabled).toBe(true);
  expect(button.label).toBe("Custom");
});
