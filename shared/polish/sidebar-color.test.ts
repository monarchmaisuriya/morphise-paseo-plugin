import { expect, it } from "vitest";
import { THEME_CATALOG_ID } from "./theme";
import { selectedSidebarColor } from "./sidebar-color";

it("applies the selected profile sidebar colour without requiring message restyling", () => {
  expect(selectedSidebarColor({ sidebar: "#000000" }, THEME_CATALOG_ID)).toEqual({ sidebar: "#000000" });
  expect(selectedSidebarColor({ sidebar: "#000000" }, "other/theme")).toBeUndefined();
  expect(selectedSidebarColor(undefined, THEME_CATALOG_ID)).toBeUndefined();
  expect(selectedSidebarColor({}, THEME_CATALOG_ID)).toEqual({ sidebar: "" });
});
