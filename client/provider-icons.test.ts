import { expect, it } from "vitest";
import { providerIconColor } from "./provider-icons";

it("keeps provider accents consistent and unknown providers theme-owned", () => {
  expect(providerIconColor("claude", "#aaaaaa")).toBe("#dca285");
  expect(providerIconColor("codex", "#aaaaaa")).toBe("#4fc9a8");
  expect(providerIconColor("opencode", "#aaaaaa")).toBe("#5d9be9");
  expect(providerIconColor("unknown", "#aaaaaa")).toBe("#aaaaaa");
  expect(providerIconColor("constructor", "#aaaaaa")).toBe("#aaaaaa");
});
