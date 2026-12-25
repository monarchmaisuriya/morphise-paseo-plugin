import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ownPlanFiles } from "./plan-files";

const run = promisify(execFile);
const git = async (cwd: string, args: string[]) => { try { await run("git", args, { cwd }); return 0; } catch (error) { return (error as { code: number }).code; } };
let dir = "";
beforeEach(async () => { dir = await realpath(await mkdtemp(join(tmpdir(), "plans-"))); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const file = (path: string, created = true) => ({ id: `file:${path}`, name: path.split("/").at(-1)!, path, created });

it("offers only a file the chat made, still there, inside its folder, and not tracked by git", async () => {
  await run("git", ["init", "-q"], { cwd: dir });
  await mkdir(join(dir, "docs"));
  for (const name of ["new_plan.md", "tracked_plan.md", "read_plan.md", "[x]_plan.md"]) await writeFile(join(dir, "docs", name), "x");
  await run("git", ["add", "docs/tracked_plan.md"], { cwd: dir });
  const outside = await mkdtemp(join(tmpdir(), "other-"));
  await writeFile(join(outside, "a_plan.md"), "x");
  await symlink(join(outside, "a_plan.md"), join(dir, "link_plan.md"));
  await symlink(outside, join(dir, "linked"));
  const files = [file(join(dir, "docs/new_plan.md")), file("docs/[x]_plan.md"), file(join(dir, "docs/tracked_plan.md")), file(join(dir, "docs/read_plan.md"), false), file(join(dir, "docs/gone_plan.md")),
    file(join(outside, "a_plan.md")), file(join(dir, "link_plan.md")), file(join(dir, "linked/a_plan.md")), file("../a_plan.md")];
  expect((await ownPlanFiles(files, dir, git)).map((entry) => entry.name)).toEqual(["new_plan.md", "[x]_plan.md"]);
  await rm(outside, { recursive: true, force: true });
});

it("offers a file in a folder without git, and nothing when git cannot answer", async () => {
  await writeFile(join(dir, "a_plan.md"), "x");
  expect(await ownPlanFiles([file("a_plan.md")], dir, git)).toHaveLength(1);
  expect(await ownPlanFiles([file("a_plan.md")], dir, async () => null)).toEqual([]);
});

it("offers nothing when git fails inside a repository", async () => {
  await run("git", ["init", "-q"], { cwd: dir });
  await mkdir(join(dir, "docs"));
  await writeFile(join(dir, "docs/a_plan.md"), "x");
  await run("git", ["add", "docs/a_plan.md"], { cwd: dir });
  await writeFile(join(dir, ".git", "index"), "broken");
  expect(await git(dir, ["ls-files"])).toBe(128);
  expect(await ownPlanFiles([file("docs/a_plan.md")], dir, git)).toEqual([]);
});
