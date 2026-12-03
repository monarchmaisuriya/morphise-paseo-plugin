import { expect, it } from "vitest";
import { timelineModeButton } from "./timeline-mode-button";

it("offers all conversation modes and changes only the saved mode on explicit selection", async () => {
  const chat: Record<string, unknown> = { toolCalls: "cards", polish: { timelineMode: "detailed", merge: false } };
  const button = timelineModeButton({ polish: { timelineMode: "detailed" } }, async (change) => { change(chat); });
  expect(button.label).toBe("Detail: Detailed");
  expect(chat).toEqual({ toolCalls: "cards", polish: { timelineMode: "detailed", merge: false } });
  expect(button.behavior.kind).toBe("menu");
  if (button.behavior.kind !== "menu") throw new Error("Expected mode menu");
  expect(button.behavior.items.map((item) => item.id)).toEqual(["custom", "simple", "standard", "detailed"]);
  const custom = button.behavior.items[0];
  if (custom.kind !== "item" || custom.behavior.kind !== "action") throw new Error("Expected Custom action");
  await custom.behavior.onPress();
  expect(chat).toEqual({ toolCalls: "cards", polish: { merge: false } });
});

it("disables detail modes when Morphise rows are disabled", () => {
  const button = timelineModeButton({ enabled: false }, async () => { throw new Error("No preview write"); });
  expect(button.disabled).toBe(true);
  expect(button.label).toBe("Detail: Custom");
});
