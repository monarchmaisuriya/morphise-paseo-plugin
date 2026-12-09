import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it } from "vitest";
import { copilotSettingsPath, homeLabel, sourceSpecs } from "./sources";

let home: string;
beforeEach(async () => { home = await mkdtemp(join(tmpdir(), "mcp-sources-")); });
afterEach(async () => { await rm(home, { recursive: true, force: true }); });
async function fixture(path: string, text = "{}") { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); }
const specs = async (family: string, env: Record<string, string> = {}, roots: string[] = []) => {
  const notices: string[] = [];
  const result = await sourceSpecs({ family, home, env, roots, notices });
  return { notices, list: result.map(spec => [homeLabel(home, spec.path), spec.scope, spec.primary, spec.writable, spec.projectRoot ? homeLabel(home, spec.projectRoot) : undefined]) };
};

it("locates Claude user, private-per-project and shared project files", async () => {
  const repo = join(home, "repo");
  await mkdir(repo);
  expect((await specs("claude", {}, [repo])).list).toEqual([
    ["~/.claude.json", "user", true, true, undefined],
    ["~/.claude.json", "local", false, true, "~/repo"],
    ["~/repo/.mcp.json", "project", true, true, undefined],
  ]);
  expect((await specs("claude", { CLAUDE_CONFIG_DIR: join(home, "work") })).list[0]![0]).toBe("~/work/.claude.json");
});

it("walks project ancestors only inside a Git repository", async () => {
  const repo = join(home, "repo"), child = join(repo, "packages/app");
  await mkdir(child, { recursive: true });
  expect((await specs("codex", {}, [child])).list.map(item => item[0])).toEqual(["~/.codex/config.toml", "~/repo/packages/app/.codex/config.toml"]);
  await fixture(join(repo, ".git"), "gitdir: elsewhere");
  expect((await specs("codex", {}, [child])).list).toEqual([
    ["~/.codex/config.toml", "user", true, true, undefined],
    ["~/repo/packages/app/.codex/config.toml", "project", true, true, undefined],
    ["~/repo/packages/.codex/config.toml", "project", false, true, undefined],
    ["~/repo/.codex/config.toml", "project", false, true, undefined],
  ]);
});

it("prefers an existing OpenCode JSONC file and honors directory overrides", async () => {
  await fixture(join(home, "xdg/opencode/opencode.jsonc"));
  const { list } = await specs("opencode", { XDG_CONFIG_HOME: join(home, "xdg"), OPENCODE_CONFIG_DIR: join(home, "custom"), OPENCODE_CONFIG: join(home, "explicit.json") });
  expect(list.map(item => item[0])).toEqual(["~/xdg/opencode/opencode.jsonc", "~/custom/opencode.json", "~/custom/opencode.jsonc", "~/explicit.json"]);
  expect(list[0]![2]).toBe(true);
});

it("uses OMP profiles and marks files OMP only reads as read-only", async () => {
  const repo = join(home, "repo");
  await mkdir(repo);
  const { list } = await specs("omp", { OMP_PROFILE: "work" }, [repo]);
  expect(list).toEqual([
    ["~/.omp/profiles/work/agent/mcp.json", "user", true, true, undefined],
    ["~/.omp/profiles/work/agent/.mcp.json", "user", false, false, undefined],
    ["~/repo/.omp/mcp.json", "project", true, true, undefined],
    ["~/repo/.omp/.mcp.json", "project", false, false, undefined],
    ["~/repo/mcp.json", "project", false, false, undefined],
    ["~/repo/.mcp.json", "project", false, false, undefined],
  ]);
  expect((await specs("omp", { PI_CONFIG_DIR: "config" })).list[0]![0]).toBe("~/config/agent/mcp.json");
  expect((await specs("omp", { OMP_PROFILE: "../bad" })).notices.join(" ")).toContain("profile name");
});

it("locates Pi, Copilot, Antigravity and Muse files", async () => {
  const repo = join(home, "repo");
  await mkdir(repo);
  expect((await specs("pi", {}, [repo])).list.map(item => item[0])).toEqual(["~/.pi/agent/mcp.json", "~/repo/.pi/mcp.json"]);
  expect((await specs("copilot", { COPILOT_HOME: join(home, "cp") }, [repo])).list.map(item => item[0])).toEqual(["~/cp/mcp-config.json", "~/repo/.github/mcp.json", "~/repo/.mcp.json"]);
  expect(copilotSettingsPath(home, { COPILOT_HOME: join(home, "cp") })).toBe(join(home, "cp/settings.json"));
  expect((await specs("antigravity", {}, [repo])).list.map(item => item[0])).toEqual(["~/.gemini/config/mcp_config.json", "~/repo/.agents/mcp_config.json"]);
  expect((await specs("muse", { XDG_CONFIG_HOME: join(home, "x") }, [repo])).list).toEqual([["~/x/muse/settings.json", "user", true, true, undefined], ["~/repo/.mcp.json", "project", false, false, undefined]]);
});

it("falls back to defaults for relative directory overrides and returns nothing for unknown families", async () => {
  const result = await specs("codex", { CODEX_HOME: "relative" });
  expect(result.list[0]![0]).toBe("~/.codex/config.toml");
  expect(result.notices.join(" ")).toContain("CODEX_HOME is not an absolute path");
  expect((await specs("not-a-provider")).list).toEqual([]);
});
