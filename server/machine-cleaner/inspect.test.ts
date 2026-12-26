import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { link, mkdir, mkdtemp, realpath, rm, symlink, truncate, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "./inspect";
import { DEFAULT_SCAN_OPTIONS } from "./options";

let root: string;
beforeEach(async () => { root = await realpath(await mkdtemp(join(tmpdir(), "inspect-"))); });
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true }); });
const run = (mode: "disk" | "projects" | "installers", path?: string, signal = new AbortController().signal) =>
  inspect({ mode, token: "test", path }, { ...DEFAULT_SCAN_OPTIONS, scanInstallers: true, largeFileRoots: [root], excludedPaths: [join(root, "private")] }, null, signal);

it("counts linked files once, measures sparse allocation and refuses escapes", async () => {
  const file = join(root, "data");
  await writeFile(file, "");
  await truncate(file, 1e7);
  await link(file, join(root, "alias"));
  await writeFile(join(root, "private"), "hidden");
  await symlink(tmpdir(), join(root, "escape"));
  const result = await run("disk");
  expect(result.rows[0]?.size).toBe(1e7);
  expect(result.rows[0]?.allocated).toBeLessThan(1e7);
  expect((await run("disk", root)).rows).toHaveLength(1);
  await expect(run("disk", join(root, "escape"))).rejects.toThrow();
  await expect(run("disk", tmpdir())).rejects.toThrow();
  await expect(run("disk", root, AbortSignal.abort())).rejects.toThrow();
});

it("requires a manifest and flags protected descendants", async () => {
  await mkdir(join(root, "target", ".git"), { recursive: true });
  expect((await run("projects")).rows).toHaveLength(0);
  await writeFile(join(root, "Cargo.toml"), "");
  expect((await run("projects")).rows[0]?.detail).toContain("repository");
});

it("groups equal content and rejects equal size as proof", async () => {
  for (const name of ["first", "second", "third"]) {
    const path = join(root, name + ".iso");
    await writeFile(path, name === "third" ? "other" : "hello");
    await utimes(path, 1, 1);
  }
  const rows = (await run("installers")).rows;
  expect(rows.filter(row => row.detail.includes("Duplicate"))).toHaveLength(2);
});

it("groups generated directories by project and marks live references", async () => {
  await writeFile(join(root, "package.json"), "{}");
  for (const name of ["node_modules", ".next"]) {
    await mkdir(join(root, name));
    await writeFile(join(root, name, "file"), "abc");
  }
  const result = await inspect({ mode: "projects", token: "p" }, { ...DEFAULT_SCAN_OPTIONS, largeFileRoots: [root] }, {
    agents: { list: async () => ({ entries: [{ cwd: root }] }) },
    workspaces: { list: async () => ({ entries: [] }), ref: () => { throw new Error("read only"); } },
  }, new AbortController().signal);
  expect(result.rows).toMatchObject([{ path: root, size: 6, detail: expect.stringContaining("active workspace") }]);
});

it("reports a disconnected root and keeps installer review opt-in", async () => {
  const options = { ...DEFAULT_SCAN_OPTIONS, largeFileRoots: [join(root, "missing")] };
  const signal = new AbortController().signal;
  expect((await inspect({ mode: "disk", token: "d" }, options, null, signal)).warnings.join()).toContain("ENOENT");
  expect((await inspect({ mode: "installers", token: "i" }, options, null, signal)).warnings.join()).toContain("Enable");
});

it.skipIf(process.platform !== "darwin")("matches multiple copies without claiming shared data", async () => {
  vi.stubEnv("HOME", root);
  for (const name of ["First", "Second"]) {
    const contents = join(root, "Applications", name + ".app", "Contents");
    await mkdir(contents, { recursive: true });
    await writeFile(join(contents, "Info.plist"), '<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>test.example.app</string></dict></plist>');
  }
  for (const dir of ["Caches", "Group Containers"]) await mkdir(join(root, "Library", dir, "test.example.app"), { recursive: true });
  const report = await inspect({ mode: "apps", token: "a" }, { ...DEFAULT_SCAN_OPTIONS, excludedPaths: ["/Applications", "/System/Applications"] }, null, new AbortController().signal);
  const match = report.rows.find(row => row.path.includes("Caches"));
  expect(match?.detail).toContain("First.app");
  expect(match?.detail).toContain("Second.app");
  expect(report.rows.find(row => row.path.includes("Group Containers"))?.detail).toContain("protected");
});

it.skipIf(process.platform !== "darwin")("only lists ZIP names on request", async () => {
  await writeFile(join(root, "notes.txt"), "example");
  execFileSync("/usr/bin/zip", ["-q", "old.zip", "notes.txt"], { cwd: root });
  await utimes(join(root, "old.zip"), 1, 1);
  expect((await run("installers")).rows).toEqual([]);
  const report = await inspect({ mode: "installers", token: "z", archives: true }, { ...DEFAULT_SCAN_OPTIONS, scanInstallers: true, largeFileRoots: [root] }, null, new AbortController().signal);
  expect(report.rows[0]?.detail).toContain("notes.txt");
});

it.skipIf(process.platform === "win32")("excludes fresh logs and separates protected archives", async () => {
  vi.stubEnv("HOME", root);
  for (const file of ["Logs/current.log", "Logs/old.log", "Developer/Xcode/Archives/app"]) {
    await mkdir(join(root, "Library", file, ".."), { recursive: true });
    await writeFile(join(root, "Library", file), "123");
  }
  await utimes(join(root, "Library/Logs/old.log"), 1, 1);
  const report = await inspect({ mode: "tools", token: "t" }, DEFAULT_SCAN_OPTIONS, null, new AbortController().signal);
  expect(report.rows.find(row => row.path.endsWith("Logs"))?.size).toBe(3);
  expect(report.rows.find(row => row.path.endsWith("Archives"))?.detail).toContain("Protected");
});
