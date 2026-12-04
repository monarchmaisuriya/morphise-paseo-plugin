import { expect, it } from "vitest";
import { providerIconColor } from "./provider-icons";

it("keeps provider accents consistent and unknown providers theme-owned", () => {
  expect(providerIconColor("claude", "#aaaaaa")).toBe("#dca285");
  expect(providerIconColor("codex", "#aaaaaa")).toBe("#79c9b5");
  expect(providerIconColor("unknown", "#aaaaaa")).toBe("#aaaaaa");
  expect(providerIconColor("constructor", "#aaaaaa")).toBe("#aaaaaa");
});
