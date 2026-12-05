import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const { markValue } = await import("./link-icons");

describe("link mark values", () => {
  it("gives each file type its own mark, folders a folder, and unknown extensions a plain file", () => {
    const value = (ext: string) => markValue({ kind: "file", ext });
    expect(["ts", "py", "dockerfile"].map(value)).toEqual(["code", "code", "code"]);
    expect(["md", "pdf", "readme"].map(value)).toEqual(["text", "text", "text"]);
    expect(["json", "yaml", "toml"].map(value)).toEqual(["config", "config", "config"]);
    expect([value("png"), value("mp4"), value("mp3"), value("zip"), value("csv"), value("sh"), value("env"), value("sql"), value("woff2")]).toEqual(["image", "video", "audio", "archive", "sheet", "shell", "secret", "data", "font"]);
    expect(value("")).toBe("folder");
    expect(value("xyz")).toBe("file");
    expect(markValue({ kind: "web" })).toBe("web");
    expect(markValue({ kind: "brand", brand: "github" })).toBe("github");
  });
});
