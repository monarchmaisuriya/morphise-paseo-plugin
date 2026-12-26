import { describe, expect, it } from "vitest";
import { guideText } from "./guide";

describe("report authoring guidance", () => {
  it.each(["reports", "charts", "tables"])("gives %s a shared section rhythm and keeps table filters grouped", (topic) => {
    const guide = guideText(topic);
    expect(guide.known).toBe(true);
    expect(guide.text).toContain('class="report"');
    expect(guide.text).toContain('class="report-heading"');
    expect(guide.text).toContain('class="report-data"');
    expect(guide.text).toContain("24px between sections");
    expect(guide.text).toContain("plain div around each supporting table");
  });

  it("opens the reports guide with the design rules, then the report shape and the spacing example", () => {
    const guide = guideText("reports");
    expect(guide.known).toBe(true);
    expect(guide.text.indexOf("Design\n")).toBe(0);
    for (const rule of ["Answer first", "Reports have no h1", "Say each number once", "A number is shown with its unit", "Colour carries meaning only", "no private codes", "An empty result says what was checked"]) expect(guide.text).toContain(rule);
    expect(guide.text.indexOf("# Reports and dashboards")).toBeGreaterThan(guide.text.indexOf("Answer first"));
    expect(guide.text.indexOf("Report spacing")).toBeGreaterThan(guide.text.indexOf("# Reports and dashboards"));
  });

  it("keeps the mock-ups guide's own heading order and warns against generated-looking styles", () => {
    const guide = guideText("mockups").text;
    expect(guide).toContain("h2 under h1");
    expect(guide).toContain("gradient text");
    expect(guide).toContain("cards inside cards");
  });

  it("lists reports first for an unknown topic", () => {
    expect(guideText("poems").text).toMatch(/^Pick a topic: reports, charts, tables,/);
  });
});

it("teaches agents how to put a control before the chart that reads it and preserve HTML choices", () => {
  const guide = guideText("interactive").text;
  expect(guide).toContain("morphise-live");
  expect(guide).toContain('name="seats"');
  expect(guide.indexOf('"type":"range"')).toBeGreaterThan(0);
  expect(guide.indexOf('"type":"bars"')).toBeGreaterThan(guide.indexOf('"type":"range"'));
});
