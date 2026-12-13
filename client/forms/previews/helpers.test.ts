import { describe, expect, it } from "vitest";
import { polishPrefs } from "../../../shared/polish/prefs";
import { pageHeightNote, shownRichText } from "./helpers";

describe("messages mock", () => {
  it("shows the fixed rich text only while Paseo is restyled", () => {
    expect(shownRichText(polishPrefs({}))).toMatchObject({ quote: "a", table: "a" });
    expect(shownRichText(polishPrefs({ polish: { restyle: true } }))).toMatchObject({ quote: "a", table: "d" });
  });
});

describe("pages mock", () => {
  it("words the page height limit", () => {
    expect(pageHeightNote(500)).toContain("500 px");
    expect(pageHeightNote(0)).toBe("Pages show at their full height.");
  });
});
