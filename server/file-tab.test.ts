import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkspaceFile, insideRoot, workspaceFiles } from "./file-tab";
import { matchFiles } from "../shared/file-tab";

let root: string, outside: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "morphise-file-tab-")); outside = mkdtempSync(join(tmpdir(), "morphise-file-tab-out-")); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); });

describe("a new file", () => {
  it("is created empty inside the workspace, with its missing folders", async () => {
    expect(await createWorkspaceFile(root, "src/notes/today.md")).toEqual({ ok: true, path: "src/notes/today.md", created: true });
    expect(readFileSync(join(root, "src/notes/today.md"), "utf8")).toBe("");
  });
  it("never overwrites an existing file", async () => {
    writeFileSync(join(root, "keep.txt"), "kept");
    expect(await createWorkspaceFile(root, "keep.txt")).toEqual({ ok: true, path: "keep.txt", created: false });
    expect(readFileSync(join(root, "keep.txt"), "utf8")).toBe("kept");
  });
  it.each([["../escape.txt"], ["/etc/passwd"], ["a/../../escape.txt"], ["C:/x.txt"], [""], ["   "]])("refuses %j", async (path) => {
    const result = await createWorkspaceFile(root, path);
    expect(result.ok).toBe(false);
    expect(existsSync(join(outside, "escape.txt"))).toBe(false);
  });
  it("refuses a folder that links outside the workspace", async () => {
    symlinkSync(outside, join(root, "linked"));
    expect(await createWorkspaceFile(root, "linked/x.txt")).toMatchObject({ ok: false, reason: "That folder links outside the workspace." });
    expect(existsSync(join(outside, "x.txt"))).toBe(false);
  });
  it("refuses a path that names a folder", async () => {
    mkdirSync(join(root, "docs"));
    expect(await createWorkspaceFile(root, "docs")).toMatchObject({ ok: false });
    expect(await createWorkspaceFile(root, "docs/")).toMatchObject({ ok: false, reason: "Add a file name after the folder." });
  });
  it("keeps a path inside its root", () => {
    expect(insideRoot("/w", "a/b.txt")).toBe("/w/a/b.txt");
    expect(insideRoot("/w", "a\\b.txt")).toBe("/w/a/b.txt");
    expect(insideRoot("/w", "..")).toBeNull();
    expect(insideRoot("/w", ".")).toBeNull();
  });
});

describe("the workspace's files", () => {
  it("lists what git tracks or would track, without ignored files", async () => {
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "secret.env\n");
    writeFileSync(join(root, "a.ts"), "");
    writeFileSync(join(root, "secret.env"), "");
    mkdirSync(join(root, "src")); writeFileSync(join(root, "src/b.ts"), "");
    expect((await workspaceFiles(root)).files.sort()).toEqual([".gitignore", "a.ts", "src/b.ts"]);
  });
  it("lists the files of repositories inside the workspace's own (a folder holding several repositories)", async () => {
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, "project.json"), "");
    for (const repo of ["backend", "web"]) {
      mkdirSync(join(root, repo, "src"), { recursive: true });
      execFileSync("git", ["init", "-q"], { cwd: join(root, repo) });
      writeFileSync(join(root, repo, ".gitignore"), "*.log\n");
      writeFileSync(join(root, repo, "src/main.ts"), "");
      writeFileSync(join(root, repo, "debug.log"), "");
    }
    expect((await workspaceFiles(root)).files.sort()).toEqual(["backend/.gitignore", "backend/src/main.ts", "project.json", "web/.gitignore", "web/src/main.ts"]);
  });
  it("lists repositories the workspace keeps out of its own git, as independent projects do", async () => {
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, "project.json"), "");
    mkdirSync(join(root, "backend"));
    execFileSync("git", ["init", "-q"], { cwd: join(root, "backend") });
    writeFileSync(join(root, "backend/app.py"), "");
    writeFileSync(join(root, ".git/info/exclude"), "/backend\n");
    expect((await workspaceFiles(root)).files.sort()).toEqual(["backend/app.py", "project.json"]);
  });
  it("lists the repositories inside a plain folder", async () => {
    mkdirSync(join(root, "api"));
    execFileSync("git", ["init", "-q"], { cwd: join(root, "api") });
    writeFileSync(join(root, "api/server.ts"), "");
    writeFileSync(join(root, "notes.md"), "");
    expect((await workspaceFiles(root)).files.sort()).toEqual(["api/server.ts", "notes.md"]);
  });
  it("walks a plain folder, skipping build folders, and says when it stopped early", async () => {
    mkdirSync(join(root, "node_modules/x"), { recursive: true }); writeFileSync(join(root, "node_modules/x/i.js"), "");
    writeFileSync(join(root, "one.md"), ""); writeFileSync(join(root, "two.md"), "");
    expect(await workspaceFiles(root)).toEqual({ files: ["one.md", "two.md"], truncated: false });
    expect((await workspaceFiles(root, 1)).truncated).toBe(true);
  });
});

describe("finding a file", () => {
  it("puts exact and leading name matches before path matches, shorter first", () => {
    const files = ["docs/readme-old.md", "README.md", "src/components/readme.tsx", "server/read.ts"];
    expect(matchFiles(files, "readme.md")).toEqual(["README.md"]);
    expect(matchFiles(files, "readme")).toEqual(["README.md", "docs/readme-old.md", "src/components/readme.tsx"]);
    expect(matchFiles(files, "src read")).toEqual(["src/components/readme.tsx"]);
    expect(matchFiles(files, "")).toEqual(files);
  });
});
