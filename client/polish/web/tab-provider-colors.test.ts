import { describe, expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
import { providerIconColor } from "../../provider-icons";
import { clearTabColors, paintTabs, providerLookup, TAB_MARK } from "./tab-provider-colors";

// Just enough of the DOM a tab is: an element with a test id, attributes, an inline style and children.
class Node {
  attributes = new Map<string, string>();
  styles = new Map<string, string>();
  children: Node[] = [];
  constructor(readonly tagName: string, attributes: Record<string, string> = {}, children: Node[] = []) {
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value);
    this.children = children;
  }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  hasAttribute(name: string) { return this.attributes.has(name); }
  style = {
    getPropertyValue: (name: string) => this.styles.get(name) ?? "",
    setProperty: (name: string, value: string) => void this.styles.set(name, value),
    removeProperty: (name: string) => void this.styles.delete(name),
  };
  all(): Node[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  querySelectorAll(selector: string): Node[] {
    if (selector === "svg") return this.all().filter((n) => n.tagName === "svg");
    if (selector === `[${TAB_MARK}]`) return this.all().filter((n) => n.hasAttribute(TAB_MARK));
    const prefix = /^\[data-testid\^="([^"]+)"\]$/.exec(selector)?.[1];
    if (prefix) return this.all().filter((n) => (n.getAttribute("data-testid") ?? "").startsWith(prefix));
    throw new Error(`Unexpected selector ${selector}`);
  }
}

// A desktop tab as Paseo's WorkspaceTabIcon draws it: the tab, the handle, the icon slot, the status wrapper and the provider
// SVG, whose fill is the neutral theme colour (ClaudeIcon writes the colour it gets as fill).
const tab = (agentId: string) => {
  const glyph = new Node("svg", { fill: "#888888" });
  const element = new Node("div", { "data-testid": `workspace-tab-agent_${agentId}` }, [new Node("div", {}, [new Node("div", {}, [new Node("div", {}, [glyph])])]), new Node("div", {}, [new Node("span")])]);
  return { element, glyph };
};
const strip = (...tabs: Node[]) => new Node("div", { "data-testid": "workspace-tabs-row" }, [...tabs, new Node("div", { "data-testid": "workspace-tab-terminal_t1" }, [new Node("svg")])]);

describe("provider colours on workspace tabs", () => {
  it("draws a known provider's tab icon in its sidebar colour, and leaves an unknown provider's alone", () => {
    const claude = tab("a1"), codex = tab("a2"), custom = tab("a3"), unseen = tab("a4");
    const root = strip(claude.element, codex.element, custom.element, unseen.element);
    const providers = new Map([["a1", "claude"], ["a2", "codex"], ["a3", "my-own-agent"]]);
    paintTabs(root, (id) => providers.get(id));
    expect(claude.glyph.style.getPropertyValue("fill")).toBe(providerIconColor("claude", ""));
    expect(claude.glyph.style.getPropertyValue("color")).toBe(providerIconColor("claude", ""));
    expect(codex.glyph.style.getPropertyValue("fill")).toBe(providerIconColor("codex", ""));
    expect(claude.glyph.hasAttribute(TAB_MARK)).toBe(true);
    expect(custom.glyph.style.getPropertyValue("fill")).toBe("");
    expect(unseen.glyph.style.getPropertyValue("color")).toBe("");
    expect(root.querySelectorAll(`[${TAB_MARK}]`)).toHaveLength(2);
  });

  it("follows a tab whose agent changes provider, and restores Paseo's colour once it has none", () => {
    const one = tab("a1");
    const root = strip(one.element);
    const providers = new Map([["a1", "claude"]]);
    const providerOf = (id: string) => providers.get(id);
    paintTabs(root, providerOf);
    providers.set("a1", "opencode");
    paintTabs(root, providerOf);
    expect(one.glyph.style.getPropertyValue("fill")).toBe(providerIconColor("opencode", ""));
    providers.delete("a1");
    paintTabs(root, providerOf);
    expect(one.glyph.style.getPropertyValue("fill")).toBe("");
    expect(one.glyph.style.getPropertyValue("color")).toBe("");
    expect(one.glyph.hasAttribute(TAB_MARK)).toBe(false);
  });

  it("removes every colour it set when Morphise stops", () => {
    const one = tab("a1"), two = tab("a2");
    const root = strip(one.element, two.element);
    paintTabs(root, (id) => (id === "a1" ? "claude" : "codex"));
    clearTabColors(root);
    expect(one.glyph.style.getPropertyValue("fill")).toBe("");
    expect(two.glyph.style.getPropertyValue("color")).toBe("");
    expect(root.querySelectorAll(`[${TAB_MARK}]`)).toHaveLength(0);
  });

  it("reads each tab's agent once, asks again after a failed read, and drops a read that lands after Morphise stops", async () => {
    const asked: string[] = [];
    let changed = 0;
    const answers: Record<string, () => Promise<string | null>> = { a1: async () => "claude", a2: async () => { throw new Error("offline"); }, a3: async () => null };
    const lookup = providerLookup((id) => { asked.push(id); return answers[id]!(); }, () => changed++);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const id of ["a1", "a1", "a2", "a3"]) expect(lookup.providerOf(id)).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lookup.providerOf("a1")).toBe("claude");
    expect(lookup.providerOf("a3")).toBeUndefined();
    expect(changed).toBe(1);
    expect(asked).toEqual(["a1", "a2", "a3"]);
    lookup.providerOf("a2");
    expect(asked).toEqual(["a1", "a2", "a3", "a2"]);
    answers.a4 = async () => "codex";
    lookup.providerOf("a4");
    lookup.stop();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(changed).toBe(1);
    warn.mockRestore();
  });
});
