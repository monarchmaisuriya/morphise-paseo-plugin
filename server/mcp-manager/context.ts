import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";

export type Paseo = PluginHandlerContext["paseo"];
type RecordValue = Record<string, unknown>;
export const families = new Set(["claude", "codex", "opencode", "opencode-v1", "opencode-v2", "pi", "omp", "copilot", "antigravity", "muse"]);
const allowedEnv = new Set(["HOME", "XDG_CONFIG_HOME", "CLAUDE_CONFIG_DIR", "CODEX_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT", "PI_CONFIG_DIR", "PI_CODING_AGENT_DIR", "OMP_PROFILE", "PI_PROFILE", "COPILOT_HOME"]);
const familyEnv: Record<string, readonly string[]> = {
  claude: ["CLAUDE_CONFIG_DIR"], codex: ["CODEX_HOME"], copilot: ["COPILOT_HOME"],
  opencode: ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  "opencode-v1": ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  "opencode-v2": ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  pi: ["PI_CODING_AGENT_DIR", "PI_CONFIG_DIR", "PI_PROFILE"], omp: ["PI_CONFIG_DIR", "OMP_PROFILE", "PI_PROFILE"],
  antigravity: [], muse: ["XDG_CONFIG_HOME"],
};
export function record(value: unknown): value is RecordValue { return value !== null && typeof value === "object" && !Array.isArray(value); }
function safeEnv(value: unknown): Record<string, string> {
  return record(value) ? Object.fromEntries(Object.entries(value).filter(([key, entry]) => allowedEnv.has(key) && typeof entry === "string")) as Record<string, string> : {};
}

export function nativeContext(id: string, providers: RecordValue, base: Record<string, string>): { family?: string; env?: Record<string, string>; notice?: string; optionsNotice?: string } {
  const chain: RecordValue[] = [], seen = new Set<string>();
  let current = id;
  for (let depth = 0; depth <= 10; depth++) {
    if (seen.has(current)) return { notice: "Provider inheritance contains a cycle; its configuration files cannot be located." };
    seen.add(current);
    const value = Object.hasOwn(providers, current) ? providers[current] : undefined;
    const config: RecordValue = record(value) ? value : {};
    chain.unshift(config);
    if (Object.hasOwn(config, "command")) return { notice: "A custom launch command may change where this provider reads MCP configuration." };
    if (Object.hasOwn(config, "params") || (record(config.options) && Object.hasOwn(config.options, "extraArgs"))) return { notice: "Provider launch overrides may change where this provider reads MCP configuration." };
    if (config.extends !== undefined) {
      if (typeof config.extends !== "string" || !config.extends || depth === 10) return { notice: "Provider inheritance is invalid or exceeds 10 links." };
      current = config.extends;
      continue;
    }
    if (!families.has(current)) return {};
    const merged = Object.assign({}, base, ...chain.map(entry => safeEnv(entry.env))) as Record<string, string>;
    const relevant = new Set(["HOME", ...familyEnv[current]]);
    const env = Object.fromEntries(Object.entries(merged).filter(([key]) => relevant.has(key)));
    if (env.PI_CONFIG_DIR !== undefined && (!env.PI_CONFIG_DIR || env.PI_CONFIG_DIR.length > 2048 || env.PI_CONFIG_DIR.includes("\0") || env.PI_CONFIG_DIR.split(/[\\/]/).includes(".."))) return { notice: "The Pi configuration root is unsafe or exceeds its size limit." };
    const invalidDirectory = Object.entries(env).some(([key, value]) => !["OPENCODE_CONFIG_CONTENT", "OMP_PROFILE", "PI_PROFILE", "PI_CONFIG_DIR"].includes(key) && (!value || !isAbsolute(value)));
    if (invalidDirectory) return { notice: "A configuration directory override is not an absolute path." };
    return { family: current, env, optionsNotice: chain.some(entry => Object.hasOwn(entry, "options")) ? "Provider options are not evaluated; the files listed are the provider's documented defaults." : undefined };
  }
  return { notice: "Provider inheritance exceeds 10 links." };
}

export interface ProviderContext { id: string; label: string; available: boolean; family?: string; env?: Record<string, string>; home: string; notices: string[] }
export interface HostContext { providers: ProviderContext[]; roots: string[]; notices: string[] }

export async function bounded<T>(deadline: number, action: () => Promise<T>): Promise<T> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("MCP configuration deadline reached.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([Promise.resolve().then(action), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("MCP configuration deadline reached.")), remaining); })]); }
  finally { if (timer !== undefined) clearTimeout(timer); }
}

// Resolves which native family and environment each connected provider uses, plus registered project roots.
export async function hostContext(paseo: Paseo, options: { home?: string; env?: Record<string, string | undefined>; deadline: number; extraProviders?: string[] }): Promise<HostContext> {
  const notices: string[] = [];
  const [catalog, config] = await Promise.allSettled([bounded(options.deadline, () => paseo.providers.snapshot()), bounded(options.deadline, () => paseo.config.get())]);
  if (catalog.status === "rejected") notices.push("Provider list is unavailable. Use Refresh to try again.");
  if (config.status === "rejected") notices.push("Daemon configuration is unavailable, so provider configuration files cannot be located.");
  const overrides = config.status === "fulfilled" && record(config.value.config.providers) ? config.value.config.providers : {};
  const roots = new Set<string>();
  let rootsLimited = false;
  function addRoot(path: unknown) {
    if (typeof path !== "string" || !isAbsolute(path)) return;
    const root = resolve(path);
    if (roots.size < 100 || roots.has(root)) roots.add(root);
    else rootsLimited = true;
  }
  await Promise.all([
    (async () => {
      try {
        let cursor: string | undefined;
        const cursors = new Set<string>();
        for (let page = 0; page < 100; page++) {
          const result = await bounded(options.deadline, () => paseo.workspaces.list({ page: { limit: 100, ...(cursor ? { cursor } : {}) } }));
          for (const workspace of result.entries) { addRoot(workspace.workspaceDirectory); addRoot(workspace.projectRootPath); }
          if (!result.pageInfo.hasMore) return;
          const next = result.pageInfo.nextCursor;
          if (!next || cursors.has(next) || rootsLimited || roots.size >= 100) { rootsLimited = true; return; }
          cursors.add(next);
          cursor = next;
        }
        rootsLimited = true;
      } catch { notices.push("Workspace folders could not be fully read; some project files may be missing."); }
    })(),
    (async () => {
      try { const result = await bounded(options.deadline, () => paseo.projects.list()); for (const project of result.projects) addRoot(project.projectRootPath); }
      catch { notices.push("Registered projects could not be read; some project files may be missing."); }
    })(),
  ]);
  if (rootsLimited) notices.push("Only the first 100 project folders are shown.");
  const seen = new Map<string, { label: string; available: boolean }>();
  if (catalog.status === "fulfilled") for (const entry of catalog.value.entries) if (!seen.has(entry.provider) && seen.size < 200) seen.set(entry.provider, { label: entry.label ?? entry.provider, available: entry.status === "ready" && entry.enabled !== false });
  for (const id of options.extraProviders ?? []) if (!seen.has(id) && seen.size < 200) seen.set(id, { label: id, available: false });
  const base = safeEnv(options.env ?? process.env);
  const providers = [...seen].map(([id, summary]): ProviderContext => {
    const provider: ProviderContext = { id, ...summary, home: options.home ?? homedir(), notices: [] };
    if (config.status === "rejected") return provider;
    const context = nativeContext(id, overrides, base);
    if (context.notice) provider.notices.push(context.notice);
    if (context.optionsNotice) provider.notices.push(context.optionsNotice);
    if (context.family && context.env) { provider.family = context.family; provider.env = context.env; provider.home = context.env.HOME ?? provider.home; }
    return provider;
  });
  return { providers, roots: [...roots], notices };
}
