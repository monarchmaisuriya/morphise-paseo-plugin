import { expect, it } from "vitest";
import { clawdDarkPalette, clawdLightPalette } from "./clawd-glass-palette";
import { polishPrefs } from "./prefs";
import { chosenTheme, MORPHISE_THEME, THEME_STYLES } from "./theme";

it("keeps Morphise's colours unless another theme is chosen", () => {
  expect(polishPrefs(undefined).theme).toBe("morphise");
  expect(chosenTheme("morphise", true)).toBe(MORPHISE_THEME);
});

it("draws Clawd Glass with its own sidebar colour, which turns its styling on", () => {
  expect(chosenTheme("clawd-light", true)).toMatchObject({ appearance: "light", colors: clawdLightPalette, sidebar: clawdLightPalette.sidebar });
  expect(chosenTheme("clawd-dark", false)).toMatchObject({ appearance: "dark", colors: clawdDarkPalette, sidebar: clawdDarkPalette.sidebar });
});

it("follows the device's light or dark mode for the automatic choice", () => {
  expect(chosenTheme("clawd-auto", true).appearance).toBe("dark");
  expect(chosenTheme("clawd-auto", false).appearance).toBe("light");
});

it("offers every stored value in the dropdown", () => {
  expect(THEME_STYLES.map((style) => style.value)).toEqual(["morphise", "clawd-light", "clawd-dark", "clawd-auto"]);
  expect(polishPrefs({ polish: { theme: "clawd-dark" } }).theme).toBe("clawd-dark");
});
