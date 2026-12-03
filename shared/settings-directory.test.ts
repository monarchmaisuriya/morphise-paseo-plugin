import { expect, it } from "vitest";
import { findSettings, SETTINGS_DIRECTORY } from "./settings-directory";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

it("finds appearance and device-memory topics without reading saved values", () => {
  expect(findSettings("status rotation").map((value) => value.title)).toEqual(["Look"]);
  expect(findSettings("remember model").map((value) => value.title)).toEqual(["Quick Chat"]);
  expect(findSettings("quick sidebar recency").map((value) => value.title)).toEqual(["Quick Chat"]);
  expect(findSettings("unlisted-secret-value")).toEqual([]);
});

it("covers every settings page registered by the plugin", () => {
  const root = resolve(__dirname, "..");
  const source = readFileSync(resolve(root, "index.client.tsx"), "utf8");
  const ids = SETTINGS_DIRECTORY.map((entry) => entry.id);
  expect(ids).toEqual(["status-bar", "layouts", "general", "connections", "sidebar", "agents", "chat", "messages", "pages", "look", "buttons", "commands", "prompts", "profile", "quick-chat", "auto-fix", "branch-bases", "branch-cleanup"]);
  expect(source).toContain('title: "Search settings"');
  expect(new Set(ids).size).toBe(18);
});

it("finds loaders and the independently registered Auto-fix settings", () => {
  expect(findSettings("spinner").map((value) => value.id)).toEqual(["look"]);
  expect(findSettings("autofix").map((value) => value.id)).toEqual(["auto-fix"]);
});
