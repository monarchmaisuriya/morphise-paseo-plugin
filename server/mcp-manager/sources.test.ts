import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it } from "vitest";
import { copilotSettingsPath, homeLabel, sourceSpecs } from "./sources";

let home: string;
beforeEach(async () => { home = await mkdtemp(join(tmpdir(), "mcp-sources-")); });
afterEach(async () => { await rm(home, { recursive: true, force: true }); });
async function fixture(path: string, text = "{}") { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); }
const specs = async (family: string, env: Record<string, string> = {}) => {
  const notices: string[] = [];
  const result = await sourceSpecs({ family, home, env, notices });
  return { notices, list: result.map(spec => [homeLabel(home, spec.path), spec.primary, spec.writable]) };
};

it("locates only each provider's user-level file", async () => {
  expect((await specs("claude")).list).toEqual([["~/.claude.json", true, true]]);
  expect((await specs("claude", { CLAUDE_CONFIG_DIR: join(home, "work") })).list[0]![0]).toBe("~/work/.claude.json");
  expect((await specs("codex")).list).toEqual([["~/.codex/config.toml", true, true]]);
  expect((await specs("pi")).list).toEqual([["~/.pi/agent/mcp.json", true, true]]);
  expect((await specs("copilot", { COPILOT_HOME: join(home, "cp") })).list).toEqual([["~/cp/mcp-config.json", true, true]]);
  expect(copilotSettingsPath(home, { COPILOT_HOME: join(home, "cp") })).toBe(join(home, "cp/settings.json"));
  expect((await specs("antigravity")).list).toEqual([["~/.gemini/config/mcp_config.json", true, true]]);
  expect((await specs("muse", { XDG_CONFIG_HOME: join(home, "x") })).list).toEqual([["~/x/muse/settings.json", true, true]]);
});

it("prefers an existing OpenCode JSONC file and honors directory overrides", async () => {
  await fixture(join(home, "xdg/opencode/opencode.jsonc"));
  const { list } = await specs("opencode", { XDG_CONFIG_HOME: join(home, "xdg"), OPENCODE_CONFIG_DIR: join(home, "custom"), OPENCODE_CONFIG: join(home, "explicit.json") });
  expect(list.map(item => item[0])).toEqual(["~/xdg/opencode/opencode.jsonc", "~/custom/opencode.json", "~/custom/opencode.jsonc", "~/explicit.json"]);
  expect(list[0]![1]).toBe(true);
});

it("uses OMP profiles and keeps the file OMP only reads read-only", async () => {
  expect((await specs("omp", { OMP_PROFILE: "work" })).list).toEqual([["~/.omp/profiles/work/agent/mcp.json", true, true], ["~/.omp/profiles/work/agent/.mcp.json", false, false]]);
  expect((await specs("omp", { PI_CONFIG_DIR: "config" })).list[0]![0]).toBe("~/config/agent/mcp.json");
  expect((await specs("omp", { OMP_PROFILE: "../bad" })).notices.join(" ")).toContain("profile name");
});

it("falls back to defaults for relative directory overrides and returns nothing for unknown families", async () => {
  const result = await specs("codex", { CODEX_HOME: "relative" });
  expect(result.list[0]![0]).toBe("~/.codex/config.toml");
  expect(result.notices.join(" ")).toContain("CODEX_HOME is not an absolute path");
  expect((await specs("not-a-provider")).list).toEqual([]);
});
