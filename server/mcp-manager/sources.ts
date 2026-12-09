import { stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { McpTransport } from "../../shared/mcp-config";

export type SourceFormat = "json" | "toml";
export type SourceScope = "user" | "project" | "local";
export interface SourceSpec {
  path: string; scope: SourceScope; format: SourceFormat; writable: boolean;
  // Absent files are only offered as targets for new servers, never listed.
  primary: boolean;
  // Claude keeps private per-project servers inside ~/.claude.json under this registered root.
  projectRoot?: string;
  // Copilot project files may hold a bare map of servers instead of an mcpServers object.
  bareMap?: boolean;
  initial?: string;
  // The registered project folder a project file belongs to; it must exist before Morphise creates the file.
  root?: string;
}
// Native path/schema references (provider files are read and patched, never executed):
// Claude: https://code.claude.com/docs/en/mcp and https://code.claude.com/docs/en/settings
// Codex: https://developers.openai.com/codex/mcp
// OpenCode v1/current: https://opencode.ai/v1/docs/mcp-servers, https://opencode.ai/docs/mcp-servers, https://opencode.ai/config.json
// Pi: https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/mcp.md
// OMP: https://github.com/can1357/oh-my-pi/blob/main/docs/mcp-config.md
// Copilot: https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers and cli-config-dir-reference
// Antigravity: https://antigravity.google/docs/mcp
// Muse: https://dev.meta.ai/docs/muse-code/extending and /configuration
export const familyTransports: Record<string, McpTransport[]> = {
  claude: ["stdio", "http", "sse"], codex: ["stdio", "http"], opencode: ["stdio", "http"], "opencode-v1": ["stdio", "http"], "opencode-v2": ["stdio", "http"],
  pi: ["stdio", "http"], omp: ["stdio", "http", "sse"], copilot: ["stdio", "http", "sse"], antigravity: ["stdio", "http"], muse: ["stdio", "http"],
};

export function homeLabel(home: string, path: string): string {
  const suffix = relative(home, path);
  return (suffix === "" ? "~" : suffix !== ".." && !suffix.startsWith("../") && !isAbsolute(suffix) ? `~/${suffix}` : path).slice(0, 2048);
}

async function exists(path: string): Promise<boolean> {
  try { await stat(path); return true; } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return false;
    throw error;
  }
}

// Registered roots plus their ancestors up to the enclosing Git repository; without a boundary only the root itself.
export async function projectFolders(home: string, roots: readonly string[], notices: string[]): Promise<string[]> {
  const folders = new Set<string>();
  for (const root of [...new Set(roots.filter(isAbsolute).map(path => resolve(path)))].slice(0, 100)) {
    const chain: string[] = [];
    let current = root, boundary = false;
    for (let depth = 0; depth < 20 && current !== dirname(current) && current !== home; depth++) {
      chain.push(current);
      try { if (await exists(join(current, ".git"))) { boundary = true; break; } }
      catch { notices.push("A project folder could not be inspected; parent folders were skipped."); break; }
      current = dirname(current);
    }
    for (const path of boundary ? chain : [root]) if (path !== home && path !== dirname(path)) folders.add(path);
  }
  return [...folders];
}

export async function sourceSpecs(input: { family: string; home: string; env: Record<string, string>; roots: readonly string[]; notices: string[] }): Promise<SourceSpec[]> {
  const { family, env, notices } = input, home = resolve(input.home);
  const roots = [...new Set(input.roots.filter(isAbsolute).map(path => resolve(path)))].filter(root => root !== home);
  const folders = await projectFolders(home, roots, notices);
  const specs: SourceSpec[] = [];
  const add = (spec: Omit<SourceSpec, "format" | "writable" | "primary"> & Partial<SourceSpec>) => {
    if (!specs.some(item => item.path === spec.path && item.projectRoot === spec.projectRoot)) specs.push({ format: "json", writable: true, primary: false, ...spec });
  };
  function directory(key: string, fallback: string): string {
    const value = env[key];
    if (!value) return fallback;
    if (!isAbsolute(value)) { notices.push(`${key} is not an absolute path; the default location is used.`); return fallback; }
    return value;
  }
  const configHome = directory("XDG_CONFIG_HOME", join(home, ".config"));
  const projectPrimary = (path: (root: string) => string, extra: Partial<SourceSpec> = {}) => {
    for (const folder of folders) add({ path: path(folder), scope: "project", primary: roots.includes(folder), root: folder, ...extra });
  };
  switch (family) {
    case "claude": {
      const user = env.CLAUDE_CONFIG_DIR ? join(directory("CLAUDE_CONFIG_DIR", join(home, ".claude")), ".claude.json") : join(home, ".claude.json");
      add({ path: user, scope: "user", primary: true });
      for (const root of roots) add({ path: user, scope: "local", projectRoot: root });
      projectPrimary(root => join(root, ".mcp.json"));
      notices.push("Claude stores on/off per project. Switch user and shared project servers on or off from Claude's /mcp menu.");
      break;
    }
    case "codex": {
      add({ path: join(directory("CODEX_HOME", join(home, ".codex")), "config.toml"), scope: "user", format: "toml", primary: true });
      projectPrimary(root => join(root, ".codex/config.toml"), { format: "toml" });
      notices.push("Codex reads project files only for trusted projects.");
      break;
    }
    case "opencode": case "opencode-v1": case "opencode-v2": {
      const userDir = join(configHome, "opencode");
      const pick = async (dir: string) => await exists(join(dir, "opencode.jsonc")) && !(await exists(join(dir, "opencode.json"))) ? join(dir, "opencode.jsonc") : join(dir, "opencode.json");
      add({ path: await pick(userDir), scope: "user", primary: true });
      for (const dir of [userDir]) add({ path: join(dir, "opencode.jsonc"), scope: "user" });
      if (env.OPENCODE_CONFIG_DIR) { const dir = directory("OPENCODE_CONFIG_DIR", userDir); add({ path: join(dir, "opencode.json"), scope: "user" }); add({ path: join(dir, "opencode.jsonc"), scope: "user" }); }
      if (env.OPENCODE_CONFIG) {
        if (isAbsolute(env.OPENCODE_CONFIG)) add({ path: env.OPENCODE_CONFIG, scope: "user" });
        else notices.push("OPENCODE_CONFIG is not an absolute path and is not shown.");
      }
      for (const folder of folders) {
        add({ path: await pick(folder), scope: "project", primary: roots.includes(folder), root: folder });
        add({ path: join(folder, "opencode.jsonc"), scope: "project", root: folder });
        add({ path: join(folder, ".opencode/opencode.json"), scope: "project", root: folder });
        add({ path: join(folder, ".opencode/opencode.jsonc"), scope: "project", root: folder });
      }
      if (env.OPENCODE_CONFIG_CONTENT !== undefined) notices.push("Servers set through OPENCODE_CONFIG_CONTENT come from the environment and are not shown.");
      notices.push("OpenCode merges these files; a project file overrides a user file with the same server name.");
      break;
    }
    case "pi": {
      add({ path: join(directory("PI_CODING_AGENT_DIR", join(home, ".pi/agent")), "mcp.json"), scope: "user", primary: true });
      projectPrimary(root => join(root, ".pi/mcp.json"));
      break;
    }
    case "omp": {
      const configRoot = env.PI_CONFIG_DIR ? isAbsolute(env.PI_CONFIG_DIR) ? env.PI_CONFIG_DIR : join(home, env.PI_CONFIG_DIR) : join(home, ".omp");
      const profile = (env.OMP_PROFILE ?? env.PI_PROFILE ?? "").trim();
      let agentDir = directory("PI_CODING_AGENT_DIR", join(configRoot, "agent"));
      if (profile && profile !== "default") {
        if (!/^[a-zA-Z0-9_-]+$/.test(profile)) { notices.push("The OMP profile name is not valid, so its files cannot be located."); break; }
        agentDir = join(configRoot, "profiles", profile, "agent");
      }
      add({ path: join(agentDir, "mcp.json"), scope: "user", primary: true });
      add({ path: join(agentDir, ".mcp.json"), scope: "user", writable: false });
      projectPrimary(root => join(root, ".omp/mcp.json"));
      for (const folder of folders) {
        add({ path: join(folder, ".omp/.mcp.json"), scope: "project", writable: false });
        add({ path: join(folder, "mcp.json"), scope: "project", writable: false });
        add({ path: join(folder, ".mcp.json"), scope: "project", writable: false });
      }
      break;
    }
    case "copilot": {
      const dir = directory("COPILOT_HOME", join(home, ".copilot"));
      add({ path: join(dir, "mcp-config.json"), scope: "user", primary: true });
      projectPrimary(root => join(root, ".github/mcp.json"), { bareMap: true });
      for (const folder of folders) add({ path: join(folder, ".mcp.json"), scope: "project", bareMap: true, root: folder });
      break;
    }
    case "antigravity": {
      add({ path: join(home, ".gemini/config/mcp_config.json"), scope: "user", primary: true });
      projectPrimary(root => join(root, ".agents/mcp_config.json"));
      break;
    }
    case "muse": {
      add({ path: join(configHome, "muse/settings.json"), scope: "user", primary: true, initial: '{\n  "schema_version": 1\n}\n' });
      for (const folder of folders) add({ path: join(folder, ".mcp.json"), scope: "project", writable: false });
      break;
    }
  }
  return specs;
}

export function copilotSettingsPath(home: string, env: Record<string, string>): string {
  const dir = env.COPILOT_HOME && isAbsolute(env.COPILOT_HOME) ? env.COPILOT_HOME : join(home, ".copilot");
  return join(dir, "settings.json");
}
