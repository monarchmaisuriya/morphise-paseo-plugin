import { expect, it } from "vitest";
import { polishPrefs } from "./prefs";
import { THEME_STYLES } from "./theme";

it("keeps Morphise's look unless Glass is chosen", () => {
  expect(polishPrefs(undefined).theme).toBe("morphise");
  expect(polishPrefs({ polish: { theme: "glass" } }).theme).toBe("glass");
});

it("reads a saved Clawd Glass choice as Morphise Glass, its replacement", () => {
  for (const theme of ["clawd-light", "clawd-dark", "clawd-auto"]) expect(polishPrefs({ polish: { theme } } as never).theme).toBe("glass");
  expect(polishPrefs({ polish: { theme: "unknown" } } as never).theme).toBe("morphise");
});

it("offers every stored value in the dropdown", () => {
  expect(THEME_STYLES.map((style) => style.value)).toEqual(["morphise", "glass"]);
});
