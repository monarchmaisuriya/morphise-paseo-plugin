import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import JSON5 from "json5";
import { parse as parseToml } from "smol-toml";
import type { McpDeclaration } from "../../shared/mcp-inventory";

export interface NativeInventoryBudget { bytes: number; sources: number; deadline: number }
interface InventoryInput { family: string; home: string; env: Record<string, string | undefined>; roots: string[]; maxSources?: number; budget?: NativeInventoryBudget }
type RecordValue = Record<string, unknown>;
type Scope = McpDeclaration["scope"];
const MAX_BYTES = 1024 * 1024;
const FAMILIES = new Set(["claude", "codex", "opencode", "opencode-v1", "opencode-v2", "pi", "omp", "copilot", "antigravity", "muse"]);
// Native path/schema references (declarations only, never provider loaders):
// Claude: https://code.claude.com/docs/en/mcp-quickstart
// Codex: https://learn.chatgpt.com/docs/config-file/config-basic
// OpenCode v1/v2: https://opencode.ai/v1/docs/mcp-servers and https://opencode.ai/docs/mcp-servers
// Pi: Paseo docs/providers.md (built-in MCP and pi-mcp-adapter have separate runtime semantics).
// OMP: https://github.com/can1357/oh-my-pi/blob/main/docs/mcp-config.md
// Copilot: https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers
// Antigravity: https://antigravity.google/docs/mcp/
// Muse: https://dev.meta.ai/docs/muse-code/configuration and /extending
function record(value: unknown): value is RecordValue { return value !== null && typeof value === "object" && !Array.isArray(value); }
function errorCode(error: unknown): unknown { return record(error) ? error.code : undefined; }
function boundedObject(value: unknown): boolean {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  let count = 0;
  while (stack.length) {
    const item = stack.pop()!;
    if (++count > 100000 || item.depth > 64) return false;
    if (item.value !== null && typeof item.value === "object") {
      for (const child of Object.values(item.value)) {
        if (stack.length + count >= 100000) return false;
        stack.push({ value: child, depth: item.depth + 1 });
      }
    }
  }
  return true;
}

export async function inspectNativeMcps(input: InventoryInput): Promise<{ entries: McpDeclaration[]; notices: string[]; supported: boolean }> {
  const entries: McpDeclaration[] = [], notices: string[] = [];
  if (!FAMILIES.has(input.family)) return { entries, notices: ["Native configuration adapter is not supported."], supported: false };
  const home = resolve(input.home), env = input.env;
  const limit = Number.isFinite(input.maxSources) ? Math.max(0, Math.min(1000, Math.floor(input.maxSources!))) : 1000;
  // Remaining bytes/sources are shared by reference across provider inspections.
  const budget = input.budget ?? { bytes: 8 * MAX_BYTES, sources: 1000, deadline: Date.now() + 10000 };
  const sources = new Set<string>(), declarations = new Set<string>();
  function notice(message: string) { if (notices.length < 100 && !notices.includes(message)) notices.push(message); }
  function available(): boolean {
    if (!Number.isFinite(budget.deadline) || Date.now() >= budget.deadline) { notice("Native inventory deadline reached; inventory is partial."); return false; }
    if (!Number.isFinite(budget.bytes) || budget.bytes <= 0) { notice("Native inventory total byte limit reached; inventory is partial."); return false; }
    if (!Number.isFinite(budget.sources) || budget.sources <= 0) { notice("Native configuration source limit reached; inventory is partial."); return false; }
    return true;
  }
  function label(path: string): string {
    const suffix = relative(home, path);
    return (suffix === "" ? "~" : suffix !== ".." && !suffix.startsWith("../") && !isAbsolute(suffix) ? `~/${suffix}` : path).slice(0, 2048);
  }
  function directory(key: string, fallback: string): string {
    const value = env[key];
    if (!value) return fallback;
    if (!isAbsolute(value)) { notice("Relative configuration directory override was not inspected."); return fallback; }
    return value;
  }
  function transport(value: RecordValue): McpDeclaration["transport"] {
    const kind = value.transport ?? value.type;
    if (kind === "stdio" || kind === "local") return "stdio";
    if (kind === "sse") return "sse";
    if (kind === "http" || kind === "streamable_http" || kind === "remote") return "http";
    if (kind !== undefined) return "unknown";
    if (typeof value.command === "string" || Array.isArray(value.command)) return "stdio";
    if (typeof value.url === "string" || typeof value.serverUrl === "string") return "http";
    return "unknown";
  }
  function addMap(value: unknown, source: string, scope: Scope, settings: RecordValue = {}) {
    if (value === undefined) return;
    if (!record(value)) { notice("A native MCP server map has an invalid shape; inventory is partial."); return; }
    for (const [name, config] of Object.entries(value)) {
      if (!record(config) || name.length === 0 || name.length > 256) { notice("A native MCP declaration has an invalid shape; inventory is partial."); continue; }
      const key = JSON.stringify([input.family, source, name]);
      if (declarations.has(key)) continue;
      if (entries.length >= 2000) { notice("Native declaration limit reached; inventory is partial."); return; }
      declarations.add(key);
      let configured: McpDeclaration["configured"] = input.family === "muse" ? "unknown" : "enabled";
      if (typeof config.enabled === "boolean") configured = config.enabled ? "enabled" : "disabled";
      if (typeof config.disabled === "boolean") configured = config.disabled ? "disabled" : "enabled";
      if (Array.isArray(settings.enabledServers) && settings.enabledServers.includes(name)) configured = "enabled";
      if (Array.isArray(settings.disabledServers) && settings.disabledServers.includes(name)) configured = "disabled";
      if (transport(config) === "unknown") notice("A native MCP transport could not be determined; inventory is partial.");
      entries.push({ name, transport: transport(config), source, scope, configured });
    }
  }
  function consume(value: unknown, source: string, scope: Scope) {
    if (!boundedObject(value)) { notice("Native configuration object complexity limit reached; inventory is partial."); return; }
    if (!record(value)) { notice("A native configuration has an invalid shape; inventory is partial."); return; }
    if (input.family === "codex") { addMap(value.mcp_servers, source, scope); return; }
    if (input.family.startsWith("opencode")) {
      if (value.mcp !== undefined && !record(value.mcp)) notice("A native MCP server map has an invalid shape; inventory is partial.");
      if (record(value.mcp)) {
        addMap(value.mcp.servers, `${source} (v2 layout)`.slice(0, 2048), scope);
        const legacy = Object.fromEntries(Object.entries(value.mcp).filter(([key]) => !["servers", "timeout", "enabled", "disabled"].includes(key)));
        addMap(legacy, `${source} (v1 layout)`.slice(0, 2048), scope);
      }
      return;
    }
    if (input.family === "claude" && scope === "user" && record(value.projects)) {
      for (const root of roots) {
        const project = value.projects[root];
        if (record(project)) addMap(project.mcpServers, `${source} (project ${label(root)})`.slice(0, 2048), "project");
      }
    }
    if (input.family === "copilot" && scope === "project" && value.mcpServers === undefined) addMap(value, source, scope);
    else if (input.family === "muse") { addMap(value.mcp_servers, source, scope); addMap(value.mcpServers, source, scope); }
    else addMap(value.mcpServers ?? value["mcp-servers"], source, scope, input.family === "omp" ? value : {});
  }
  async function read(path: string, scope: Scope, format: "json" | "json5" | "toml" = "json", settingsOnly = false) {
    path = resolve(path);
    if (sources.has(path)) return;
    if (sources.size >= limit) { notice("Native configuration source limit reached; inventory is partial."); return; }
    if (!available()) return;
    sources.add(path);
    budget.sources--;
    let handle;
    try {
      // Nonblocking open prevents a named pipe from hanging before fstat rejects it.
      handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
      const info = await handle.stat();
      if (!info.isFile()) { notice("A native configuration is not a regular file; inventory is partial."); return; }
      if (info.size > MAX_BYTES) { notice("A native configuration exceeds the 1 MiB read limit; inventory is partial."); return; }
      if (info.size > budget.bytes) { notice("Native inventory total byte limit reached; inventory is partial."); return; }
      const bytes = Buffer.alloc(Math.min(MAX_BYTES + 1, Math.floor(budget.bytes)));
      let offset = 0;
      while (offset < bytes.length) {
        const result = await handle.read(bytes, offset, bytes.length - offset, offset);
        if (result.bytesRead === 0) break;
        offset += result.bytesRead;
      }
      budget.bytes -= offset;
      if (offset > MAX_BYTES) { notice("A native configuration exceeds the 1 MiB read limit; inventory is partial."); return; }
      if (offset !== info.size || (await handle.stat()).size !== offset) { notice("A native configuration changed while being read; inventory is partial."); return; }
      let value: unknown;
      try {
        const text = bytes.subarray(0, offset).toString("utf8");
        value = format === "toml" ? parseToml(text, { unsafeKeyBehaviour: "throw", maxDepth: 64 }) : format === "json5" ? JSON5.parse(text) : JSON.parse(text);
      } catch { notice("A native configuration could not be parsed; inventory is partial."); return; }
      if (settingsOnly) {
        if (!boundedObject(value)) notice("Native configuration object complexity limit reached; inventory is partial.");
        else if (!record(value)) notice("Native MCP settings have an invalid shape; inventory is partial.");
        else if (Array.isArray(value.disabledMcpServers)) {
          for (const entry of entries) if (value.disabledMcpServers.includes(entry.name)) entry.configured = "disabled";
        }
      } else consume(value, label(path), scope);
    } catch (error) {
      if (errorCode(error) !== "ENOENT" && errorCode(error) !== "ENOTDIR") notice("A native configuration could not be read; inventory is partial.");
    } finally { if (handle) await handle.close().catch(() => { notice("A native configuration handle could not be closed."); }); }
  }
  const roots = [...new Set(input.roots.slice(0, 20).filter(isAbsolute).map(path => resolve(path)))];
  if (input.roots.length > 20) notice("Workspace root limit reached; inventory is partial.");
  const projects = new Set<string>();
  for (const root of roots) {
    const chain: string[] = [];
    let current = root, boundary = false;
    for (let depth = 0; depth < 20 && current !== dirname(current) && current !== home; depth++) {
      if (!available()) break;
      chain.push(current);
      try { await stat(join(current, ".git")); boundary = true; break; } catch (error) {
        if (errorCode(error) !== "ENOENT" && errorCode(error) !== "ENOTDIR") { notice("A workspace boundary could not be inspected; ancestor inventory is partial."); break; }
      }
      current = dirname(current);
    }
    // Without a repository boundary only the registered root is in scope.
    for (const path of boundary ? chain : [root]) if (path !== home && path !== dirname(path)) projects.add(path);
  }
  const configHome = directory("XDG_CONFIG_HOME", join(home, ".config"));
  switch (input.family) {
    case "claude": {
      await read(env.CLAUDE_CONFIG_DIR ? join(directory("CLAUDE_CONFIG_DIR", join(home, ".claude")), ".claude.json") : join(home, ".claude.json"), "user");
      for (const root of projects) await read(join(root, ".mcp.json"), "project");
      notice("Claude project approvals, managed policy, plugins and session overrides are not evaluated.");
      break;
    }
    case "codex": {
      await read(join(directory("CODEX_HOME", join(home, ".codex")), "config.toml"), "user", "toml");
      for (const root of projects) await read(join(root, ".codex/config.toml"), "project", "toml");
      break;
    }
    case "opencode": case "opencode-v1": case "opencode-v2": {
      const dirs = [join(configHome, "opencode"), ...[...projects].flatMap(root => [root, join(root, ".opencode")])];
      if (env.OPENCODE_CONFIG_DIR) dirs.push(directory("OPENCODE_CONFIG_DIR", join(configHome, "opencode")));
      for (const dir of dirs) {
        const scope = dir === join(configHome, "opencode") || dir === env.OPENCODE_CONFIG_DIR ? "user" : "project";
        await read(join(dir, "opencode.json"), scope, "json5");
        await read(join(dir, "opencode.jsonc"), scope, "json5");
      }
      if (env.OPENCODE_CONFIG) {
        if (isAbsolute(env.OPENCODE_CONFIG)) await read(env.OPENCODE_CONFIG, "user", "json5");
        else notice("Relative explicit OpenCode configuration was not inspected.");
      }
      if (env.OPENCODE_CONFIG_CONTENT !== undefined) {
        if (sources.size >= limit) notice("Native configuration source limit reached; inventory is partial.");
        else if (!available()) { /* available records the exhausted shared budget. */ }
        else if (Buffer.byteLength(env.OPENCODE_CONFIG_CONTENT) > MAX_BYTES) notice("Inline native configuration exceeds the 1 MiB read limit; inventory is partial.");
        else if (Buffer.byteLength(env.OPENCODE_CONFIG_CONTENT) > budget.bytes) notice("Native inventory total byte limit reached; inventory is partial.");
        else {
          budget.sources--;
          budget.bytes -= Buffer.byteLength(env.OPENCODE_CONFIG_CONTENT);
          try { consume(JSON5.parse(env.OPENCODE_CONFIG_CONTENT), "inline", "inline"); }
          catch { notice("Inline native configuration could not be parsed; inventory is partial."); }
        }
      }
      notice("OpenCode v1/v2 declarations are inspected separately; version-specific precedence is not evaluated.");
      break;
    }
    case "pi": {
      await read(join(directory("PI_CODING_AGENT_DIR", join(home, ".pi/agent")), "mcp.json"), "user");
      for (const root of projects) await read(join(root, ".pi/mcp.json"), "project");
      notice("Pi extension-specific configuration and runtime discovery are not evaluated.");
      break;
    }
    case "omp": {
      const configRoot = env.PI_CONFIG_DIR ? isAbsolute(env.PI_CONFIG_DIR) ? env.PI_CONFIG_DIR : join(home, env.PI_CONFIG_DIR) : join(home, ".omp");
      const profile = (env.OMP_PROFILE ?? env.PI_PROFILE ?? "").trim();
      let agentDir = directory("PI_CODING_AGENT_DIR", join(configRoot, "agent"));
      if (profile && profile !== "default") {
        if (/^[a-zA-Z0-9_-]+$/.test(profile)) agentDir = join(configRoot, "profiles", profile, "agent");
        else { notice("OMP profile name was not inspected; inventory is partial."); break; }
      }
      await read(join(agentDir, "mcp.json"), "user"); await read(join(agentDir, ".mcp.json"), "user");
      for (const root of projects) {
        await read(join(root, ".omp/mcp.json"), "project"); await read(join(root, ".omp/.mcp.json"), "project");
        await read(join(root, "mcp.json"), "project"); await read(join(root, ".mcp.json"), "project");
      }
      notice("OMP enable and disable lists apply per file here; cross-source overrides, imported providers and runtime filters are not evaluated.");
      break;
    }
    case "copilot": {
      const dir = directory("COPILOT_HOME", join(home, ".copilot"));
      await read(join(dir, "mcp-config.json"), "user", "json5");
      for (const root of projects) { await read(join(root, ".mcp.json"), "project", "json5"); await read(join(root, ".github/mcp.json"), "project", "json5"); }
      await read(join(dir, "settings.json"), "user", "json5", true);
      break;
    }
    case "antigravity": {
      await read(join(home, ".gemini/config/mcp_config.json"), "user");
      for (const root of projects) await read(join(root, ".agents/mcp_config.json"), "project");
      break;
    }
    case "muse": {
      await read(join(configHome, "muse/settings.json"), "user");
      for (const root of projects) await read(join(root, ".mcp.json"), "project");
      notice("Muse omitted enable flags have unknown configured state; project discovery varies by version.");
      break;
    }
  }
  notice("Read-only declarations only: trust, managed policy, plugins, session overrides and live connection state are not fully covered.");
  return { entries, notices, supported: true };
}
