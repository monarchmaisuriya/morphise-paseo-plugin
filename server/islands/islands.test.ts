import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("@getpaseo/plugin/server", async () => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  return { execCommand: promisify(execFile) };
});

import { islandSettings } from "../../shared/islands/settings";
import { saveAttachment } from "./attachments";
import { listBranches } from "./git";

let repo: string;
const saved: string[] = [];
beforeAll(async () => {
  repo = await mkdtemp(join(tmpdir(), "morphise-islands-"));
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
  git("init", "-q", "-b", "main");
  git("commit", "-q", "--allow-empty", "-m", "first");
  git("branch", "feature");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
});
afterAll(async () => {
  await rm(repo, { recursive: true, force: true });
  for (const path of saved) await rm(dirname(path), { recursive: true, force: true });
});

it("is off until it is turned on", () => {
  expect(islandSettings.schema.parse({})).toMatchObject({ layout: false, dialog: false });
});

it("lists a project's branches and its default, without the remote's HEAD", async () => {
  const { branches, defaultBranch } = await listBranches({ cwd: repo });
  expect([...branches].sort()).toEqual(["feature", "main", "origin/main"]);
  expect(defaultBranch).toBe("origin/main");
  await expect(listBranches({ cwd: "relative" })).rejects.toThrow("absolute");
});

it("saves an attached file under its plain name, readable by this user only", async () => {
  const { path, size } = await saveAttachment({ fileName: "../../.notes.txt", mimeType: "text/plain", base64: Buffer.from("hello").toString("base64") });
  saved.push(path);
  expect(basename(path)).toBe("notes.txt");
  expect(path.startsWith(join(tmpdir(), "morphise-new-workspace"))).toBe(true);
  expect(size).toBe(5);
  expect(await readFile(path, "utf8")).toBe("hello");
  expect((await stat(path)).mode & 0o777).toBe(0o600);
});

it("refuses a file over 10 MB", async () => {
  await expect(saveAttachment({ fileName: "big", mimeType: "", base64: Buffer.alloc(10 * 1024 * 1024 + 1).toString("base64") })).rejects.toThrow("10 MB");
});
