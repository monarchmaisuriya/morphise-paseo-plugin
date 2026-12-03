import { expect, it } from "vitest";
import { chatLook, chatView, leaveTimelinePresetAfterEdit, type ChatSettings } from "./chat-view";
import { polishPrefs } from "./polish/prefs";

it("applies display presets without overwriting granular settings", () => {
  const custom: ChatSettings = { toolCalls: "cards", reasoning: "expand", fold: "never", density: "spacious", polish: { merge: false } };
  const simple: ChatSettings = { ...custom, polish: { ...custom.polish, timelineMode: "simple" } };
  expect(chatView(simple, [], false).reasoning).toBe("hide");
  expect(chatView(simple, [], false).hideFinished.has("read")).toBe(true);
  expect(chatLook(simple).fold).toBe("always");
  expect(polishPrefs(simple).merge).toBe("on");
  expect(custom.fold).toBe("never");
  expect(chatView({ ...simple, polish: { ...simple.polish, timelineMode: "custom" } }, [], false).reasoning).toBe("expand");
});

it("preserves modes when an unrelated visual choice or the mode itself changes", () => {
  const before: ChatSettings = { fold: "never", polish: { timelineMode: "detailed" } };
  const visual: ChatSettings = { ...before, accent: "violet" };
  leaveTimelinePresetAfterEdit(before, visual);
  expect(visual.polish?.timelineMode).toBe("detailed");
  const mode: ChatSettings = { ...before, polish: { ...before.polish, timelineMode: "simple" } };
  leaveTimelinePresetAfterEdit(before, mode);
  expect(mode.polish?.timelineMode).toBe("simple");
});

it("leaves a preset when a direct granular edit would otherwise be hidden", () => {
  const before: ChatSettings = { toolCalls: "cards", polish: { timelineMode: "detailed" } };
  const after: ChatSettings = { ...before, toolCalls: "paseo" };
  leaveTimelinePresetAfterEdit(before, after);
  expect(after.polish?.timelineMode).toBeUndefined();
  expect(before.polish?.timelineMode).toBe("detailed");
  expect(chatView(after, [], false).toolCalls).toBe("paseo");
});
