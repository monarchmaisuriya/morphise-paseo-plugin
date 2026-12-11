import { expect, it } from "vitest";
import { findSettings, pagePath, SETTINGS_DIRECTORY, SETTINGS_TABS } from "./settings-directory";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

it("finds appearance and device-memory topics without reading saved values", () => {
  expect(findSettings("status rotation").map((value) => value.title)).toEqual(["Look"]);
  expect(findSettings("remember model").map((value) => value.title)).toEqual(["Quick Chat"]);
  expect(findSettings("quick sidebar recency").map((value) => value.title)).toEqual(["Quick Chat"]);
  expect(findSettings("unlisted-secret-value")).toEqual([]);
});

it("puts every settings page in exactly one tab, and every page is provided by the plugin", () => {
  const root = resolve(__dirname, "..");
  const ids = SETTINGS_DIRECTORY.map((entry) => entry.id);
  expect(new Set(ids).size).toBe(ids.length);
  const placed = SETTINGS_TABS.flatMap((tab) => [...tab.pages]);
  expect([...placed].sort()).toEqual([...ids].sort());
  expect(SETTINGS_TABS.map((tab) => tab.title)).toEqual(["General", "Sidebar", "Chat", "Agents", "Look", "Controls"]);
  const sources = ["index.client.tsx", "client/auto-fix.register.tsx", "client/branches/register.tsx", "client/quick-chat.tsx", "client/status-bar.tsx", "client/run-action.ts", "client/agents-board/board.tsx", "client/quick-chat-preferences.tsx", "client/add-project.register.tsx"].map((file) => readFileSync(resolve(root, file), "utf8")).join("\n");
  for (const id of ids) expect(sources.includes(`"${id}"`), `page ${id} is provided`).toBe(true);
  expect(sources).not.toContain("addSettingsScreen");
  expect(pagePath("status-bar")).toBe("Sidebar › Status bar");
  expect(pagePath("look")).toBe("Look");
});

it("finds loaders and the independently registered Auto-fix settings", () => {
  expect(findSettings("spinner").map((value) => value.id)).toEqual(["look"]);
  expect(findSettings("autofix").map((value) => value.id)).toEqual(["auto-fix"]);
});
