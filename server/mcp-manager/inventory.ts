import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { mcpDeclarationSchema, type McpInventory, type McpInventoryProvider } from "../../shared/mcp-inventory";
import type { McpList } from "../../shared/mcp-manager";
import { inspectNativeMcps, type NativeInventoryBudget } from "./native-inventory";

type Paseo = PluginHandlerContext["paseo"];
type RecordValue = Record<string, unknown>;
const families = new Set(["claude", "codex", "opencode", "opencode-v1", "opencode-v2", "pi", "omp", "copilot", "antigravity", "muse"]);
const allowedEnv = new Set(["HOME", "XDG_CONFIG_HOME", "CLAUDE_CONFIG_DIR", "CODEX_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT", "PI_CONFIG_DIR", "PI_CODING_AGENT_DIR", "OMP_PROFILE", "PI_PROFILE", "COPILOT_HOME"]);
const familyEnv: Record<string, readonly string[]> = {
  claude: ["CLAUDE_CONFIG_DIR"], codex: ["CODEX_HOME"], copilot: ["COPILOT_HOME"],
  opencode: ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  "opencode-v1": ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  "opencode-v2": ["XDG_CONFIG_HOME", "OPENCODE_CONFIG", "OPENCODE_CONFIG_DIR", "OPENCODE_CONFIG_CONTENT"],
  pi: ["PI_CODING_AGENT_DIR", "PI_CONFIG_DIR", "PI_PROFILE"], omp: ["PI_CONFIG_DIR", "OMP_PROFILE", "PI_PROFILE"],
  antigravity: [], muse: ["XDG_CONFIG_HOME"],
};
const persistentNotices = [
  "Saved per-agent MCP configuration is not exposed by the public agent snapshot API and is not inspected.",
  "Other plugins' settings and dynamically injected MCP servers are not inspected.",
  "Session-only overrides and launch-time environment changes are not exposed and are not inspected.",
  "Paseo's internal host tools are not enumerated as native MCP declarations.",
  "Configured declarations do not establish live connections, authentication, approvals or tool availability.",
];
const partialNotice = "Native files are only part of the configuration; saved agents, other plugins, session overrides and managed policies remain unexposed.";
function record(value: unknown): value is RecordValue { return value !== null && typeof value === "object" && !Array.isArray(value); }
function safeEnv(value: unknown): Record<string, string> {
  return record(value) ? Object.fromEntries(Object.entries(value).filter(([key, entry]) => allowedEnv.has(key) && typeof entry === "string")) as Record<string, string> : {};
}

function nativeContext(id: string, providers: RecordValue, base: Record<string, string>) {
  const chain: RecordValue[] = [], seen = new Set<string>();
  let current = id;
  for (let depth = 0; depth <= 10; depth++) {
    if (seen.has(current)) return { notice: "Provider inheritance contains a cycle; native context is unsupported." };
    seen.add(current);
    const value = Object.hasOwn(providers, current) ? providers[current] : undefined;
    const config: RecordValue = record(value) ? value : {};
    chain.unshift(config);
    if (Object.hasOwn(config, "command")) return { notice: "A custom launch command may change native configuration; its context is unsupported." };
    if (Object.hasOwn(config, "params") || (record(config.options) && Object.hasOwn(config.options, "extraArgs"))) return { notice: "Provider launch overrides may change native configuration; its context is unsupported." };
    if (config.extends !== undefined) {
      if (typeof config.extends !== "string" || !config.extends || depth === 10) return { notice: "Provider inheritance is invalid or exceeds 10 links; native context is unsupported." };
      current = config.extends;
      continue;
    }
    if (!families.has(current)) return { notice: "Native configuration adapter is not supported for this provider." };
    const merged = Object.assign({}, base, ...chain.map(entry => safeEnv(entry.env))) as Record<string, string>;
    const relevant = new Set(["HOME", ...familyEnv[current]]);
    const env = Object.fromEntries(Object.entries(merged).filter(([key]) => relevant.has(key)));
    if (env.PI_CONFIG_DIR !== undefined && (!env.PI_CONFIG_DIR || env.PI_CONFIG_DIR.length > 2048 || env.PI_CONFIG_DIR.includes("\0") || env.PI_CONFIG_DIR.split(/[\\/]/).includes(".."))) return { notice: "The Pi configuration root is unsafe or exceeds its size limit; its context is unsupported." };
    const invalidDirectory = Object.entries(env).some(([key, value]) => !["OPENCODE_CONFIG_CONTENT", "OMP_PROFILE", "PI_PROFILE", "PI_CONFIG_DIR"].includes(key) && (!value || !isAbsolute(value)));
    if (invalidDirectory) return { notice: "A native configuration directory override is not absolute; its context is unsupported." };
    return { family: current, env, optionsNotice: chain.some(entry => Object.hasOwn(entry, "options")) ? "Provider options are not evaluated; known native configuration sources are inspected but effective launch configuration remains partial." : undefined };
  }
  return { notice: "Provider inheritance exceeds 10 links; native context is unsupported." };
}

export function createMcpInventory(options: { managed: () => Promise<McpList>; home?: string; env?: Record<string, string | undefined>; inspect?: typeof inspectNativeMcps }) {
  let inFlight: Promise<McpInventory> | undefined;
  const inspect = options.inspect ?? inspectNativeMcps;
  async function scan(paseo: Paseo): Promise<McpInventory> {
    const notices = [...persistentNotices], providers: McpInventoryProvider[] = [];
    const budget: NativeInventoryBudget = { bytes: 8 * 1024 * 1024, sources: 1000, deadline: Date.now() + 10_000 };
    async function bounded<T>(action: () => Promise<T>): Promise<T> {
      const remaining = budget.deadline - Date.now();
      if (remaining <= 0) throw new Error("Inventory deadline reached.");
      let timer: ReturnType<typeof setTimeout> | undefined;
      try { return await Promise.race([Promise.resolve().then(action), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Inventory deadline reached.")), remaining); })]); }
      finally { if (timer !== undefined) clearTimeout(timer); }
    }
    const [catalog, config, managed] = await Promise.allSettled([
      bounded(() => paseo.providers.snapshot()), bounded(() => paseo.config.get()), bounded(options.managed),
    ]);
    if (catalog.status === "rejected") notices.push("Provider catalog is unavailable; only providers assigned to managed declarations can be shown.");
    if (config.status === "rejected") notices.push("Daemon configuration is unavailable; native provider context could not be established.");
    if (managed.status === "rejected") notices.push("Morphise managed declarations could not be read; inventory is partial.");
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
            const result = await bounded(() => paseo.workspaces.list({ page: { limit: 100, ...(cursor ? { cursor } : {}) } }));
            for (const workspace of result.entries) { addRoot(workspace.workspaceDirectory); addRoot(workspace.projectRootPath); }
            if (!result.pageInfo.hasMore) return;
            const next = result.pageInfo.nextCursor;
            if (!next || cursors.has(next) || rootsLimited || roots.size >= 100) { rootsLimited = true; return; }
            cursors.add(next);
            cursor = next;
          }
          rootsLimited = true;
        } catch { notices.push("Workspace roots could not be fully read; project inventory is partial."); }
      })(),
      (async () => {
        try { const result = await bounded(() => paseo.projects.list()); for (const project of result.projects) addRoot(project.projectRootPath); }
        catch { notices.push("Registered project roots could not be read; project inventory is partial."); }
      })(),
    ]);
    if (rootsLimited) notices.push("Workspace/project root or pagination limit reached (100); project inventory is partial.");
    const discovered = new Map<string, { label: string; available: boolean }>();
    function discover(id: string, label: string, available: boolean) {
      if (discovered.has(id)) return;
      if (discovered.size >= 200) { if (!notices.includes("Provider limit reached (200); inventory is partial.")) notices.push("Provider limit reached (200); inventory is partial."); return; }
      discovered.set(id, { label, available });
    }
    if (catalog.status === "fulfilled") for (const entry of catalog.value.entries) discover(entry.provider, entry.label ?? entry.provider, entry.status === "ready" && entry.enabled !== false);
    if (managed.status === "fulfilled") for (const server of managed.value.servers) for (const id of server.providers) discover(id, id, false);
    let remainingEntries = 2000;
    for (const [id, summary] of discovered) {
      const group: McpInventoryProvider = { id, ...summary, coverage: "partial", entries: [], notices: [partialNotice] };
      function append(value: unknown) {
        const parsed = mcpDeclarationSchema.safeParse(value);
        if (!parsed.success) { if (!group.notices.includes("An invalid declaration was omitted; inventory is partial.")) group.notices.push("An invalid declaration was omitted; inventory is partial."); return; }
        if (remainingEntries <= 0) { if (!notices.includes("Declaration output limit reached (2000); inventory is partial.")) notices.push("Declaration output limit reached (2000); inventory is partial."); return; }
        group.entries.push(parsed.data);
        remainingEntries--;
      }
      if (managed.status === "fulfilled") for (const server of managed.value.servers) if (server.providers.includes(id)) append({ name: server.name, transport: server.transport, source: "Morphise managed", scope: "managed", configured: server.enabled ? "enabled" : "disabled" });
      if (config.status === "rejected") group.notices.push("Native context is unavailable because daemon configuration could not be read.");
      else {
        const context = nativeContext(id, overrides, safeEnv(options.env ?? process.env));
        if (context.optionsNotice) group.notices.push(context.optionsNotice);
        if (!context.family || !context.env) { group.coverage = "unsupported"; group.notices.push(context.notice!); }
        else if (remainingEntries === 0 || budget.bytes <= 0 || budget.sources <= 0 || Date.now() >= budget.deadline) group.notices.push("Shared inventory budget reached; native inspection was not completed.");
        else {
          try {
            const home = context.env.HOME ?? options.home ?? homedir();
            const input = { family: context.family, home, env: context.env, roots: [...roots], maxSources: budget.sources, budget };
            const result = await bounded(() => inspect(input));
            group.coverage = result.supported ? "partial" : "unsupported";
            for (const entry of result.entries) append(entry);
            group.notices.push(...result.notices.slice(0, 98).map(message => message.slice(0, 500)));
          } catch { group.coverage = "failed"; group.notices.push("Native configuration inspection failed or exceeded the request deadline; declarations are incomplete."); }
        }
      }
      group.notices = [...new Set(group.notices)].slice(0, 100);
      providers.push(group);
    }
    return { providers, notices: [...new Set(notices)].slice(0, 100), scannedAt: new Date().toISOString() };
  }
  return (paseo: Paseo): Promise<McpInventory> => {
    if (inFlight) return inFlight;
    const current = scan(paseo);
    inFlight = current;
    void current.then(() => { if (inFlight === current) inFlight = undefined; }, () => { if (inFlight === current) inFlight = undefined; });
    return current;
  };
}
