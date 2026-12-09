import { stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { McpTransport } from "../../shared/mcp-config";

export type SourceFormat = "json" | "toml";
export interface SourceSpec {
  path: string; format: SourceFormat; writable: boolean;
  // Absent files are only offered as targets for new servers, never listed.
  primary: boolean;
  initial?: string;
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

// User-level (global) configuration only. Project files (.mcp.json, .codex/, opencode.json in a
// repository) are neither listed nor edited.
export async function sourceSpecs(input: { family: string; home: string; env: Record<string, string>; notices: string[] }): Promise<SourceSpec[]> {
  const { family, env, notices } = input, home = resolve(input.home);
  const specs: SourceSpec[] = [];
  const add = (spec: Pick<SourceSpec, "path"> & Partial<SourceSpec>) => {
    if (!specs.some(item => item.path === spec.path)) specs.push({ format: "json", writable: true, primary: false, ...spec });
  };
  function directory(key: string, fallback: string): string {
    const value = env[key];
    if (!value) return fallback;
    if (!isAbsolute(value)) { notices.push(`${key} is not an absolute path; the default location is used.`); return fallback; }
    return value;
  }
  const configHome = directory("XDG_CONFIG_HOME", join(home, ".config"));
  switch (family) {
    case "claude": {
      const user = env.CLAUDE_CONFIG_DIR ? join(directory("CLAUDE_CONFIG_DIR", join(home, ".claude")), ".claude.json") : join(home, ".claude.json");
      add({ path: user, primary: true });
      notices.push("Claude stores on/off per project, so switch these servers on or off from Claude's /mcp menu.");
      break;
    }
    case "codex": {
      add({ path: join(directory("CODEX_HOME", join(home, ".codex")), "config.toml"), format: "toml", primary: true });
      break;
    }
    case "opencode": case "opencode-v1": case "opencode-v2": {
      const userDir = join(configHome, "opencode");
      const pick = async (dir: string) => await exists(join(dir, "opencode.jsonc")) && !(await exists(join(dir, "opencode.json"))) ? join(dir, "opencode.jsonc") : join(dir, "opencode.json");
      add({ path: await pick(userDir), primary: true });
      add({ path: join(userDir, "opencode.jsonc") });
      if (env.OPENCODE_CONFIG_DIR) { const dir = directory("OPENCODE_CONFIG_DIR", userDir); add({ path: join(dir, "opencode.json") }); add({ path: join(dir, "opencode.jsonc") }); }
      if (env.OPENCODE_CONFIG) {
        if (isAbsolute(env.OPENCODE_CONFIG)) add({ path: env.OPENCODE_CONFIG });
        else notices.push("OPENCODE_CONFIG is not an absolute path and is not shown.");
      }
      if (env.OPENCODE_CONFIG_CONTENT !== undefined) notices.push("Servers set through OPENCODE_CONFIG_CONTENT come from the environment and are not shown.");
      break;
    }
    case "pi": {
      add({ path: join(directory("PI_CODING_AGENT_DIR", join(home, ".pi/agent")), "mcp.json"), primary: true });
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
      add({ path: join(agentDir, "mcp.json"), primary: true });
      add({ path: join(agentDir, ".mcp.json"), writable: false });
      break;
    }
    case "copilot": {
      const dir = directory("COPILOT_HOME", join(home, ".copilot"));
      add({ path: join(dir, "mcp-config.json"), primary: true });
      break;
    }
    case "antigravity": {
      add({ path: join(home, ".gemini/config/mcp_config.json"), primary: true });
      break;
    }
    case "muse": {
      add({ path: join(configHome, "muse/settings.json"), primary: true, initial: '{\n  "schema_version": 1\n}\n' });
      break;
    }
  }
  return specs;
}

export function copilotSettingsPath(home: string, env: Record<string, string>): string {
  const dir = env.COPILOT_HOME && isAbsolute(env.COPILOT_HOME) ? env.COPILOT_HOME : join(home, ".copilot");
  return join(dir, "settings.json");
}
