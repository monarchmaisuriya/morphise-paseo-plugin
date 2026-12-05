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
