import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { absolutePath, createFileAt, kindOf, registerFileTab } from "./file-tab";
import type { PluginServerContext } from "@getpaseo/plugin/server";

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "morphise-file-tab-")); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

describe("a typed path", () => {
  it("is absolute as written, under the home folder for ~, and inside the workspace otherwise", () => {
    expect(absolutePath("/etc/hosts", "/w", "/home/me")).toBe("/etc/hosts");
    expect(absolutePath("~", "/w", "/home/me")).toBe("/home/me");
    expect(absolutePath("~/notes/a.md", "/w", "/home/me")).toBe("/home/me/notes/a.md");
    expect(absolutePath("src/app.ts", "/w", "/home/me")).toBe("/w/src/app.ts");
    expect(absolutePath("../other/x.ts", "/w/repo", "/home/me")).toBe("/w/other/x.ts");
    expect(absolutePath("src/app.ts", null, "/home/me")).toBeNull();
  });
  it("is a file, a folder or missing", async () => {
    writeFileSync(join(root, "a.txt"), "");
    expect(await kindOf(join(root, "a.txt"))).toBe("file");
    expect(await kindOf(root)).toBe("folder");
    expect(await kindOf(join(root, "nope"))).toBe("missing");
  });
});

describe("a new file", () => {
  it("is created empty anywhere, with its missing folders", async () => {
    const path = join(root, "deep/notes/today.md");
    expect(await createFileAt(path)).toEqual({ ok: true, path, created: true });
    expect(readFileSync(path, "utf8")).toBe("");
  });
  it("never overwrites an existing file", async () => {
    writeFileSync(join(root, "keep.txt"), "kept");
    expect(await createFileAt(join(root, "keep.txt"))).toEqual({ ok: true, path: join(root, "keep.txt"), created: false });
    expect(readFileSync(join(root, "keep.txt"), "utf8")).toBe("kept");
  });
  it("refuses a folder, and a path ending in a slash", async () => {
    mkdirSync(join(root, "docs"));
    expect(await createFileAt(join(root, "docs"))).toMatchObject({ ok: false, reason: `${join(root, "docs")} is a folder, not a file.` });
    expect(await createFileAt(`${join(root, "new")}/`)).toMatchObject({ ok: false, reason: "Add a file name after the folder." });
  });
});

describe("the daemon calls", () => {
  const handlers = new Map<string, (input: unknown, context: unknown) => Promise<unknown>>();
  registerFileTab({ handle: (contract: { name: string }, fn: never) => { handlers.set(contract.name, fn); } } as unknown as PluginServerContext);
  const context = (folder: string | null) => ({ paseo: { workspaces: { ref: () => ({ refresh: async () => (folder ? { workspaceDirectory: folder } : null) }) } } });
  it("look up a path relative to the workspace's folder, or an absolute one outside it", async () => {
    writeFileSync(join(root, "a.ts"), "");
    expect(await handlers.get("files.path.look-up")!({ workspaceId: "w", path: "a.ts" }, context(root))).toEqual({ ok: true, path: join(root, "a.ts"), kind: "file" });
    const elsewhere = mkdtempSync(join(tmpdir(), "morphise-file-tab-elsewhere-"));
    try {
      expect(await handlers.get("files.path.look-up")!({ workspaceId: "w", path: join(elsewhere, "b.md") }, context(root))).toEqual({ ok: true, path: join(elsewhere, "b.md"), kind: "missing" });
      expect(await handlers.get("files.path.create")!({ workspaceId: "w", path: join(elsewhere, "b.md") }, context(root))).toEqual({ ok: true, path: join(elsewhere, "b.md"), created: true });
    } finally { rmSync(elsewhere, { recursive: true, force: true }); }
  });
  it("ask for a full path when the workspace has no folder", async () => {
    expect(await handlers.get("files.path.look-up")!({ workspaceId: "w", path: "a.ts" }, context(null))).toMatchObject({ ok: false });
    expect(await handlers.get("files.path.create")!({ workspaceId: "w", path: "a.ts" }, context(null))).toMatchObject({ ok: false });
  });
});
