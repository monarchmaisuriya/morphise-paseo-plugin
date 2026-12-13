import { expect, it } from "vitest";
import { providerIconColor } from "./provider-icons";

it("keeps provider accents consistent and unknown providers theme-owned", () => {
  expect(providerIconColor("claude", "#aaaaaa")).toBe("#dca285");
  expect(providerIconColor("codex", "#ffffff")).toBe("#ffffff");
  expect(providerIconColor("opencode", "#ffffff")).toBe("#ffffff");
  expect(providerIconColor("unknown", "#aaaaaa")).toBe("#aaaaaa");
  expect(providerIconColor("constructor", "#aaaaaa")).toBe("#aaaaaa");
});
