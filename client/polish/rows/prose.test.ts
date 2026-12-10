import { describe, expect, it, vi } from "vitest";

const Markdown = () => null;
const View = () => null;
vi.mock("@getpaseo/plugin/client/ui", () => ({ Markdown }));
vi.mock("react-native", () => ({ View }));

const { Prose } = await import("./prose");

describe("Prose (markdown an agent wrote, inside Morphise's rows)", () => {
  it("hands the whole text to Paseo's own Markdown renderer, so headings, lists and links look as in a reply", () => {
    const text = "## Briefing\n\n- **Bottom line:** yes.\n\n### Questions for M\n\n1. First? [link](https://example.com)";
    const element = Prose({ text }) as { type: unknown; props: { children: { type: unknown; props: { children: string } } } };
    expect(element.props.children.type).toBe(Markdown);
    expect(element.props.children.props.children).toBe(text);
  });

  it("marks the markdown so the chat's web styles (rounded quotes) reach it outside Paseo's reply element", () => {
    const element = Prose({ text: "> quote" }) as { type: unknown; props: { dataSet?: Record<string, string> } };
    expect(element.type).toBe(View);
    expect(element.props.dataSet).toEqual({ morphiseProse: "" });
  });
});
