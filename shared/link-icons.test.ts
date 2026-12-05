import { describe, expect, it } from "vitest";
import { BRANDS, linkMark } from "./link-icons";

describe("link marks", () => {
  it("gives well-known sites their logo, subdomains included, and other web pages a globe", () => {
    expect(linkMark("https://github.com/getpaseo/plugins/pull/4456")).toEqual({ kind: "brand", brand: "github" });
    expect(linkMark("https://raw.githubusercontent.com/a/b/main/x.md")).toEqual({ kind: "brand", brand: "github" });
    expect(linkMark("https://www.anthropic.com/engineering/x")).toEqual({ kind: "brand", brand: "anthropic" });
    expect(linkMark("https://docs.claude.com/en/x")).toEqual({ kind: "brand", brand: "claude" });
    expect(linkMark("https://gemini.google.com/app")).toEqual({ kind: "brand", brand: "googlegemini" });
    expect(linkMark("http://localhost:3000/")).toEqual({ kind: "web" });
    expect(linkMark("https://notgithub.com/x")).toEqual({ kind: "web" });
  });

  it("marks paths as files, with their extension, line suffixes included", () => {
    expect(linkMark("botwise/server/hooks.ts:91-103")).toEqual({ kind: "file", ext: "ts" });
    expect(linkMark("/Users/me/docs/plan.md")).toEqual({ kind: "file", ext: "md" });
    expect(linkMark("file:///tmp/report.html")).toEqual({ kind: "file", ext: "html" });
    expect(linkMark("src/components")).toEqual({ kind: "file", ext: "" });
    expect(linkMark("README.md")).toEqual({ kind: "file", ext: "md" });
    expect(linkMark("SOUL.md:40-48")).toEqual({ kind: "file", ext: "md" });
    expect(linkMark("automations.json:12")).toEqual({ kind: "file", ext: "json" });
    expect(linkMark("index.ts:12:3-40:2")).toEqual({ kind: "file", ext: "ts" });
    expect(linkMark("README.md#L4-L9")).toEqual({ kind: "file", ext: "md" });
    expect(linkMark("app.tsx(12,3)")).toEqual({ kind: "file", ext: "tsx" });
    expect(linkMark("C:\\work\\notes.txt")).toEqual({ kind: "file", ext: "txt" });
  });

  it("recognises files known by their whole name, and more sites", () => {
    expect(linkMark("services/api/Dockerfile")).toEqual({ kind: "file", ext: "dockerfile" });
    expect(linkMark("Makefile")).toEqual({ kind: "file", ext: "makefile" });
    expect(linkMark("https://docs.python.org/3/")).toEqual({ kind: "brand", brand: "python" });
    expect(linkMark("https://developers.brevo.com/x")).toEqual({ kind: "brand", brand: "brevo" });
    expect(linkMark("https://shopify.dev/docs")).toEqual({ kind: "brand", brand: "shopify" });
    expect(linkMark("https://docs.google.com/document/d/x")).toEqual({ kind: "brand", brand: "googledocs" });
    expect(linkMark("https://developer.mozilla.org/en-US/")).toEqual({ kind: "brand", brand: "mdnwebdocs" });
  });

  it("gives mail, phone, command and plain words no mark", () => {
    expect(linkMark("mailto:a@b.c")).toBeNull();
    expect(linkMark("tel:+1555")).toBeNull();
    expect(linkMark("paseo://agent/1")).toBeNull();
    expect(linkMark("")).toBeNull();
    expect(linkMark("hello")).toBeNull();
  });

  it("keeps every logo a single SVG path", () => {
    for (const [name, path] of Object.entries(BRANDS)) expect(/^[Mm]/.test(path), name).toBe(true);
  });
});
