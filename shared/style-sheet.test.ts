import { describe, expect, it } from "vitest";
import { QUOTE_CORNERS } from "./style-sheet";

describe("QUOTE_CORNERS", () => {
  it("rounds the corners of a quote block and evens out the space around one inside a list item", () => {
    const scope = ':is([data-testid="assistant-message"], [data-testid="user-message"], [data-morphise-prose]) .enrm-text';
    expect(QUOTE_CORNERS.split("\n")).toEqual([`${scope} blockquote { border-radius: 8px !important; overflow: hidden; }`, `${scope} li blockquote { margin-top: 8px !important; margin-bottom: 4px !important; }`]);
  });
});
