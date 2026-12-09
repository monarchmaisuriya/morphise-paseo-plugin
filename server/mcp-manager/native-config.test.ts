import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mcpOverviewSchema, type McpOverview, type McpSaveInput } from "../../shared/mcp-config";
import type { McpServer } from "../../shared/mcp-manager";
import type { Paseo } from "./context";
import { createNativeConfig, type LegacyStore } from "./native-config";
import { createMcpStore } from "./store";

let home: string, backups: string;
beforeEach(async () => { home = await mkdtemp(join(tmpdir(), "native-config-")); backups = join(home, "backups"); });
afterEach(async () => { await rm(home, { recursive: true, force: true }); });
async function fixture(path: string, text: string) { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); }
const read = (path: string) => readFile(path, "utf8");
const emptyStore: LegacyStore = { inventory: async () => ({ revision: "empty", servers: [] }), definitions: async () => [], removeProviders: async () => ({ revision: "empty", servers: [] }), remove: async () => ({ revision: "empty", servers: [] }) };

function paseo(providers: string[], options: { roots?: string[]; overrides?: Record<string, unknown> } = {}): Paseo {
  return {
    providers: { snapshot: async () => ({ entries: providers.map(provider => ({ provider, label: provider.toUpperCase(), status: "ready", enabled: true })) }) },
    config: { get: async () => ({ config: { providers: options.overrides ?? {} } }) },
    workspaces: { list: async () => ({ entries: (options.roots ?? []).map(root => ({ workspaceDirectory: root, projectRootPath: root })), pageInfo: { hasMore: false, nextCursor: null } }) },
    projects: { list: async () => ({ projects: [] }) },
  } as unknown as Paseo;
}
function service(store: LegacyStore = emptyStore) { return createNativeConfig({ store, backupDirectory: backups, home, env: {} }); }
function source(overview: McpOverview, provider: string, label: string) {
  const found = overview.providers.find(item => item.id === provider)?.sources.find(item => item.label === label);
  if (!found) throw new Error(`missing ${provider} ${label}: ${JSON.stringify(overview.providers.map(item => [item.id, item.sources.map(s => s.label)]))}`);
  return found;
}
const stdio = (command: string, args: string[] = [], env: Record<string, string | null> = {}) => ({ transport: "stdio" as const, command, args, url: "", env, headers: {} });
const remote = (transport: "http" | "sse", url: string, headers: Record<string, string | null> = {}) => ({ transport, command: "", args: [], url, env: {}, headers });

const claudeText = `{
  "numStartups": 12,
  "mcpServers": {
    "docs": { "command": "npx", "args": ["-y", "docs"], "env": { "TOKEN": "secret-env-canary" } },
    "remote": { "type": "http", "url": "https://example.test/mcp", "headers": { "Authorization": "secret-header-canary" }, "timeout": 5 }
  },
  "oauthAccount": { "emailAddress": "secret-account-canary" }
}
`;

it("lists every connected provider's servers with key names only and keeps unsupported providers visible", async () => {
  await fixture(join(home, ".claude.json"), claudeText);
  const overview = await service().list(paseo(["claude", "acp-agent"]));
  expect(mcpOverviewSchema.safeParse(overview).success).toBe(true);
  const user = source(overview, "claude", "~/.claude.json");
  expect(user.servers.map(server => [server.name, server.transport, server.envKeys, server.headerKeys, server.extraKeys])).toEqual([["docs", "stdio", ["TOKEN"], [], []], ["remote", "http", [], ["Authorization"], ["timeout"]]]);
  expect(JSON.stringify(overview)).not.toMatch(/secret-(env|header|account)-canary/);
  expect(overview.providers.find(item => item.id === "acp-agent")).toMatchObject({ supported: false, sources: [], notices: ["Managing MCP servers is not supported for this provider."] });
});

it("edits only the changed entry, keeps every other byte, and writes a private backup", async () => {
  await fixture(join(home, ".claude.json"), claudeText);
  const api = service(), host = paseo(["claude"]);
  const user = source(await api.list(host), "claude", "~/.claude.json");
  await api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "remote", name: "remote", server: remote("http", "https://example.test/v2", { Authorization: "secret-header-canary" }) });
  const text = await read(join(home, ".claude.json"));
  expect(text).toBe(claudeText.replace("https://example.test/mcp", "https://example.test/v2"));
  const folders = await readdir(backups);
  expect(folders).toHaveLength(1);
  const copies = (await readdir(join(backups, folders[0]!))).filter(name => name.endsWith(".claude.json"));
  expect(await read(join(backups, folders[0]!, copies[0]!))).toBe(claudeText);
  expect((await stat(backups)).mode & 0o777).toBe(0o700);
  expect((await stat(join(backups, folders[0]!, copies[0]!))).mode & 0o777).toBe(0o600);
});

it("refuses a write when the file changed after it was listed and leaves it untouched", async () => {
  await fixture(join(home, ".claude.json"), claudeText);
  const api = service(), host = paseo(["claude"]);
  const user = source(await api.list(host), "claude", "~/.claude.json");
  const changed = claudeText.replace('"numStartups": 12', '"numStartups": 13');
  await writeFile(join(home, ".claude.json"), changed);
  await expect(api.remove(host, { provider: "claude", sourceId: user.id, revision: user.revision, name: "docs" })).rejects.toThrow("changed elsewhere");
  expect(await read(join(home, ".claude.json"))).toBe(changed);
});

it("keeps secret values unless replaced and refuses kept values when the destination changes", async () => {
  await fixture(join(home, ".claude.json"), claudeText);
  const api = service(), host = paseo(["claude"]);
  let user = source(await api.list(host), "claude", "~/.claude.json");
  await expect(api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "docs", name: "docs", server: stdio("uvx", ["docs"], { TOKEN: null }) })).rejects.toThrow("Connection details changed");
  await api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "docs", name: "docs", server: stdio("npx", ["-y", "docs"], { TOKEN: null, EXTRA: "new-value" }) });
  expect(JSON.parse(await read(join(home, ".claude.json"))).mcpServers.docs.env).toEqual({ TOKEN: "secret-env-canary", EXTRA: "new-value" });
  user = source(await api.list(host), "claude", "~/.claude.json");
  await expect(api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "docs", name: "docs", server: stdio("npx", ["-y", "docs"], { MISSING: null }) })).rejects.toThrow("kept value no longer exists");
});

it("patches Codex TOML in place, keeping comments and unrelated tables", async () => {
  const text = `# personal settings\nmodel = "o3"\n\n[mcp_servers.docs]\n# docs server\ncommand = "npx" # pinned\nargs = ["-y", "docs"]\nstartup_timeout_sec = 20\n\n[mcp_servers.docs.env]\nTOKEN = "secret-env-canary"\n\n[profiles.fast]\nmodel = "o4"\n`;
  await fixture(join(home, ".codex/config.toml"), text);
  const api = service(), host = paseo(["codex"]);
  let user = source(await api.list(host), "codex", "~/.codex/config.toml");
  expect(user.servers[0]).toMatchObject({ name: "docs", enabled: true, canToggle: true, envKeys: ["TOKEN"], extraKeys: ["startup_timeout_sec"] });
  await api.toggle(host, { provider: "codex", sourceId: user.id, revision: user.revision, name: "docs", enabled: false });
  const toggled = await read(join(home, ".codex/config.toml"));
  expect(toggled).toContain("# personal settings");
  expect(toggled).toContain("# docs server");
  expect(toggled).toContain('command = "npx" # pinned');
  expect(toggled).toContain("enabled = false");
  expect(toggled).toContain('[profiles.fast]\nmodel = "o4"');
  user = source(await api.list(host), "codex", "~/.codex/config.toml");
  expect(user.servers[0]!.enabled).toBe(false);
  await expect(api.save(host, { provider: "codex", sourceId: user.id, revision: user.revision, name: "web", server: remote("sse", "https://x.test/sse") })).rejects.toThrow("does not support the selected transport");
  await api.save(host, { provider: "codex", sourceId: user.id, revision: user.revision, name: "web", server: remote("http", "https://x.test/mcp", { "X-Key": "v" }) });
  const added = await read(join(home, ".codex/config.toml"));
  expect(added).toContain("# docs server");
  expect(added).toMatch(/web/);
  user = source(await api.list(host), "codex", "~/.codex/config.toml");
  expect(user.servers.map(server => [server.name, server.transport, server.headerKeys])).toEqual([["docs", "stdio", []], ["web", "http", ["X-Key"]]]);
});

it("edits OpenCode JSONC keeping comments, using the layout already in the file", async () => {
  const path = join(home, ".config/opencode/opencode.jsonc");
  await fixture(path, `{\n  // my theme\n  "theme": "dark",\n  "mcp": {\n    "servers": {\n      "docs": { "type": "local", "command": ["npx", "docs"], "environment": { "K": "secret-env-canary" } }, // keep\n    },\n  },\n}\n`);
  const api = service(), host = paseo(["opencode"]);
  let user = source(await api.list(host), "opencode", "~/.config/opencode/opencode.jsonc");
  expect(user.servers[0]).toMatchObject({ name: "docs", transport: "stdio", command: "npx", args: ["docs"], envKeys: ["K"], enabled: true });
  await api.toggle(host, { provider: "opencode", sourceId: user.id, revision: user.revision, name: "docs", enabled: false });
  user = source(await api.list(host), "opencode", "~/.config/opencode/opencode.jsonc");
  await api.save(host, { provider: "opencode", sourceId: user.id, revision: user.revision, name: "web", server: remote("http", "https://x.test/mcp") });
  const text = await read(path);
  expect(text).toContain("// my theme");
  expect(text).toContain("// keep");
  expect(text).toContain('"disabled": true');
  user = source(await api.list(host), "opencode", "~/.config/opencode/opencode.jsonc");
  expect(user.servers.map(server => [server.name, server.enabled])).toEqual([["docs", false], ["web", true]]);
});

it("uses the older OpenCode layout when the file has no MCP section", async () => {
  await fixture(join(home, ".config/opencode/opencode.json"), '{ "theme": "dark" }\n');
  const api = service(), host = paseo(["opencode"]);
  const user = source(await api.list(host), "opencode", "~/.config/opencode/opencode.json");
  await api.save(host, { provider: "opencode", sourceId: user.id, revision: user.revision, name: "docs", server: stdio("npx", ["docs"], { K: "v" }) });
  expect(JSON.parse(await read(join(home, ".config/opencode/opencode.json")))).toEqual({ theme: "dark", mcp: { docs: { type: "local", command: ["npx", "docs"], environment: { K: "v" }, enabled: true } } });
});

it("writes Copilot's required fields and keeps on/off in settings.json", async () => {
  await fixture(join(home, ".copilot/settings.json"), '{\n  // personal\n  "model": "x"\n}\n');
  const api = service(), host = paseo(["copilot"]);
  let user = source(await api.list(host), "copilot", "~/.copilot/mcp-config.json");
  await api.save(host, { provider: "copilot", sourceId: user.id, revision: user.revision, name: "docs", server: stdio("npx") });
  expect(JSON.parse(await read(join(home, ".copilot/mcp-config.json")))).toEqual({ mcpServers: { docs: { type: "stdio", command: "npx", args: [], tools: ["*"] } } });
  user = source(await api.list(host), "copilot", "~/.copilot/mcp-config.json");
  expect(user.servers[0]).toMatchObject({ enabled: true, canToggle: true });
  await api.toggle(host, { provider: "copilot", sourceId: user.id, revision: user.toggleRevision, name: "docs", enabled: false });
  const settings = await read(join(home, ".copilot/settings.json"));
  expect(settings).toContain("// personal");
  expect(settings).toContain('"disabledMcpServers"');
  user = source(await api.list(host), "copilot", "~/.copilot/mcp-config.json");
  expect(user.servers[0]!.enabled).toBe(false);
  await api.save(host, { provider: "copilot", sourceId: user.id, revision: user.revision, originalName: "docs", name: "docs2", server: stdio("npx") });
  expect(await read(join(home, ".copilot/settings.json"))).toContain('"docs2"');
});

it("writes Pi, OMP, Antigravity and Muse entries in their documented shapes", async () => {
  const api = service(), host = paseo(["pi", "omp", "antigravity", "muse"]);
  let overview = await api.list(host);
  const add = async (provider: string, label: string, name: string, server: McpSaveInput["server"]) => { const s = source(overview, provider, label); await api.save(host, { provider, sourceId: s.id, revision: s.revision, name, server }); };
  await add("pi", "~/.pi/agent/mcp.json", "docs", stdio("npx"));
  await add("omp", "~/.omp/agent/mcp.json", "events", remote("sse", "https://x.test/sse"));
  await add("antigravity", "~/.gemini/config/mcp_config.json", "web", remote("http", "https://x.test/mcp"));
  await add("muse", "~/.config/muse/settings.json", "web", remote("http", "https://x.test/mcp"));
  expect(JSON.parse(await read(join(home, ".pi/agent/mcp.json")))).toEqual({ mcpServers: { docs: { command: "npx" } } });
  expect(JSON.parse(await read(join(home, ".omp/agent/mcp.json")))).toEqual({ mcpServers: { events: { type: "sse", url: "https://x.test/sse" } } });
  expect(JSON.parse(await read(join(home, ".gemini/config/mcp_config.json")))).toEqual({ mcpServers: { web: { serverUrl: "https://x.test/mcp" } } });
  expect(JSON.parse(await read(join(home, ".config/muse/settings.json")))).toEqual({ schema_version: 1, mcp_servers: { web: { transport: "streamable_http", url: "https://x.test/mcp", enabled: true } } });
  overview = await api.list(host);
  const g = source(overview, "antigravity", "~/.gemini/config/mcp_config.json");
  await api.toggle(host, { provider: "antigravity", sourceId: g.id, revision: g.revision, name: "web", enabled: false });
  expect(JSON.parse(await read(join(home, ".gemini/config/mcp_config.json"))).mcpServers.web.disabled).toBe(true);
  const o = source(overview, "omp", "~/.omp/agent/mcp.json");
  await api.toggle(host, { provider: "omp", sourceId: o.id, revision: o.revision, name: "events", enabled: false });
  expect(JSON.parse(await read(join(home, ".omp/agent/mcp.json"))).mcpServers.events.enabled).toBe(false);
});

it("keeps interpolated URLs and unusual names editable and preserves extra fields", async () => {
  await fixture(join(home, ".copilot/mcp-config.json"), JSON.stringify({ mcpServers: { "team.docs/v2": { type: "http", url: "${DOCS_URL}/mcp", headers: { A: "$TOKEN" }, tools: ["read"], oauthClientId: "id" } } }));
  const api = service(), host = paseo(["copilot"]);
  const user = source(await api.list(host), "copilot", "~/.copilot/mcp-config.json");
  expect(user.servers[0]).toMatchObject({ name: "team.docs/v2", url: "${DOCS_URL}/mcp", editable: true, extraKeys: ["oauthClientId"] });
  await api.save(host, { provider: "copilot", sourceId: user.id, revision: user.revision, originalName: "team.docs/v2", name: "team.docs/v2", server: remote("http", "${DOCS_URL}/mcp/v2", { A: "$TOKEN" }) });
  expect(JSON.parse(await read(join(home, ".copilot/mcp-config.json"))).mcpServers["team.docs/v2"]).toEqual({ type: "http", url: "${DOCS_URL}/mcp/v2", headers: { A: "$TOKEN" }, tools: ["read"], oauthClientId: "id" });
});

it("shows unparsable and oversized files as not editable and never writes them", async () => {
  await fixture(join(home, ".pi/agent/mcp.json"), '{"mcpServers": {"broken": }');
  await fixture(join(home, ".gemini/config/mcp_config.json"), `{"mcpServers":{},"pad":"${"x".repeat(8 * 1024 * 1024)}"}`);
  const api = service(), host = paseo(["pi", "antigravity"]);
  const overview = await api.list(host);
  const pi = source(overview, "pi", "~/.pi/agent/mcp.json"), g = source(overview, "antigravity", "~/.gemini/config/mcp_config.json");
  expect([pi.state, pi.writable, g.state, g.writable]).toEqual(["invalid", false, "too-large", false]);
  await expect(api.save(host, { provider: "pi", sourceId: pi.id, revision: pi.revision, name: "x", server: stdio("x") })).rejects.toThrow("could not be parsed");
  expect(await read(join(home, ".pi/agent/mcp.json"))).toBe('{"mcpServers": {"broken": }');
});

it("accepts a large Claude file under the 8 MiB limit", async () => {
  const projects = Object.fromEntries(Array.from({ length: 4000 }, (_, index) => [`/p/${index}`, { history: "h".repeat(1200) }]));
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "x" } }, projects }));
  expect((await stat(join(home, ".claude.json"))).size).toBeGreaterThan(4 * 1024 * 1024);
  const api = service(), host = paseo(["claude"]);
  const user = source(await api.list(host), "claude", "~/.claude.json");
  expect(user.writable).toBe(true);
  await api.remove(host, { provider: "claude", sourceId: user.id, revision: user.revision, name: "docs" });
  expect(JSON.parse(await read(join(home, ".claude.json"))).mcpServers).toEqual({});
});

it("writes through a symlinked configuration file to its target", async () => {
  await fixture(join(home, "dotfiles/mcp.json"), '{"mcpServers":{}}');
  await mkdir(join(home, ".pi/agent"), { recursive: true });
  await symlink(join(home, "dotfiles/mcp.json"), join(home, ".pi/agent/mcp.json"));
  const api = service(), host = paseo(["pi"]);
  const user = source(await api.list(host), "pi", "~/.pi/agent/mcp.json");
  await api.save(host, { provider: "pi", sourceId: user.id, revision: user.revision, name: "docs", server: stdio("x") });
  expect(JSON.parse(await read(join(home, "dotfiles/mcp.json"))).mcpServers.docs).toEqual({ command: "x" });
  await expect((await import("node:fs/promises")).lstat(join(home, ".pi/agent/mcp.json")).then(info => info.isSymbolicLink())).resolves.toBe(true);
});

it("serializes concurrent writes to one file so the second sees the first as a change", async () => {
  await fixture(join(home, ".pi/agent/mcp.json"), '{"mcpServers":{}}');
  const api = service(), host = paseo(["pi"]);
  const user = source(await api.list(host), "pi", "~/.pi/agent/mcp.json");
  const results = await Promise.allSettled(["a", "b"].map(name => api.save(host, { provider: "pi", sourceId: user.id, revision: user.revision, name, server: stdio("x") })));
  expect(results.map(result => result.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(Object.keys(JSON.parse(await read(join(home, ".pi/agent/mcp.json"))).mcpServers)).toHaveLength(1);
});

async function legacyStore(servers: Partial<McpServer>[]) {
  const store = createMcpStore(join(home, "legacy"));
  for (const server of servers) {
    const { revision } = await store.list();
    await store.save({ revision, name: "x", enabled: true, providers: [], transport: "stdio", command: "run", args: [], url: "", env: {}, headers: {}, ...server } as never);
  }
  return store;
}

it("moves earlier Morphise servers per provider, keeping unsupported pairs on the injected list", async () => {
  const store = await legacyStore([
    { name: "events", transport: "sse", command: "", url: "https://x.test/sse", headers: { Authorization: "secret-header-canary" }, providers: ["claude", "codex"] },
    { name: "tools", providers: ["codex", "acp-agent"], env: { TOKEN: "secret-env-canary" } },
    { name: "loose", enabled: false, providers: [] },
  ]);
  const api = service(store), host = paseo(["claude", "codex", "acp-agent"]);
  const before = await api.list(host);
  expect(before.legacy?.servers.map(server => server.name)).toEqual(["events", "tools", "loose"]);
  const { results } = await api.move(host, { revision: before.legacy!.revision });
  expect(results.map(result => [result.server, result.provider, result.moved])).toEqual([
    ["events", "CLAUDE", true], ["events", "CODEX", false], ["tools", "CODEX", true], ["tools", "ACP-AGENT", false],
  ]);
  expect(results[1]!.reason).toContain("does not support SSE");
  expect(JSON.parse(await read(join(home, ".claude.json"))).mcpServers.events).toEqual({ type: "sse", url: "https://x.test/sse", headers: { Authorization: "secret-header-canary" } });
  expect(await read(join(home, ".codex/config.toml"))).toContain("secret-env-canary");
  const left = await store.definitions();
  expect(left.map(server => [server.name, server.providers])).toEqual([["events", ["codex"]], ["tools", ["acp-agent"]], ["loose", []]]);
});

it("counts an identical existing entry as moved and recovers an interrupted store update", async () => {
  await fixture(join(home, ".pi/agent/mcp.json"), '{"mcpServers":{"tools":{"command":"run"}}}');
  const store = await legacyStore([{ name: "tools", providers: ["pi", "pi-work"] }]);
  const api = service(store), host = paseo(["pi", "pi-work"], { overrides: { "pi-work": { extends: "pi" } } });
  const overview = await api.list(host);
  const { results } = await api.move(host, { revision: overview.legacy!.revision });
  expect(results.map(result => [result.provider, result.moved])).toEqual([["PI", true], ["PI-WORK", true]]);
  expect(await store.definitions()).toEqual([]);
  expect(JSON.parse(await read(join(home, ".pi/agent/mcp.json"))).mcpServers).toEqual({ tools: { command: "run" } });
});

it("keeps every written pair committed when the earlier store update fails part-way", async () => {
  const real = await legacyStore([{ name: "tools", providers: ["pi", "codex"] }]);
  let calls = 0;
  const store: LegacyStore = { ...real, inventory: real.inventory, definitions: real.definitions, remove: real.remove, removeProviders: async input => { if (++calls === 2) throw new Error("lock"); return real.removeProviders(input); } };
  const api = service(store), host = paseo(["pi", "codex"]);
  const overview = await api.list(host);
  const { results } = await api.move(host, { revision: overview.legacy!.revision });
  expect(results.map(result => [result.provider, result.moved])).toEqual([["PI", true], ["CODEX", false]]);
  expect(results[1]!.reason).toContain("move again");
  expect((await real.definitions())[0]!.providers).toEqual(["codex"]);
  const retry = await api.move(host, { revision: (await api.list(host)).legacy!.revision });
  expect(retry.results).toEqual([{ server: "tools", provider: "CODEX", moved: true, reason: "In ~/.codex/config.toml." }]);
  expect(await real.definitions()).toEqual([]);
});

it("deletes an unassigned earlier server but refuses one still assigned", async () => {
  const store = await legacyStore([{ name: "loose", enabled: false, providers: [] }, { name: "kept", providers: ["pi"] }]);
  const api = service(store), host = paseo(["pi"]);
  const legacy = (await api.list(host)).legacy!;
  await expect(api.deleteLegacy({ id: legacy.servers[1]!.id, revision: legacy.revision })).rejects.toThrow("Move this server");
  await api.deleteLegacy({ id: legacy.servers[0]!.id, revision: legacy.revision });
  expect((await store.definitions()).map(server => server.name)).toEqual(["kept"]);
});

it("adds Codex servers to an inline mcp_servers table and keeps CRLF line endings", async () => {
  await fixture(join(home, ".codex/config.toml"), 'model = "o3"\r\nmcp_servers = { a = { command = "x" } }\r\n');
  const api = service(), host = paseo(["codex"]);
  let user = source(await api.list(host), "codex", "~/.codex/config.toml");
  await api.save(host, { provider: "codex", sourceId: user.id, revision: user.revision, name: "b", server: stdio("y") });
  user = source(await api.list(host), "codex", "~/.codex/config.toml");
  expect(user.servers.map(server => server.name)).toEqual(["a", "b"]);
  await fixture(join(home, ".codex/config.toml"), '# c\r\nmodel = "o3"\r\n');
  user = source(await api.list(host), "codex", "~/.codex/config.toml");
  await api.save(host, { provider: "codex", sourceId: user.id, revision: user.revision, name: "c", server: stdio("z") });
  const text = await read(join(home, ".codex/config.toml"));
  expect(text.replace(/\r\n/g, "")).not.toContain("\n");
  expect(text).toContain("[mcp_servers.c]\r\ncommand");
});

it("keeps dotted names and non-POSIX keys editable in strict-name providers", async () => {
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { "foo.bar": { command: "x", env: { "my-key": "v" } } } }));
  const api = service(), host = paseo(["claude"]);
  const user = source(await api.list(host), "claude", "~/.claude.json");
  await api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "foo.bar", name: "foo.bar", server: stdio("x", ["--flag"], { "my-key": "v2" }) });
  expect(JSON.parse(await read(join(home, ".claude.json"))).mcpServers["foo.bar"]).toEqual({ command: "x", env: { "my-key": "v2" }, args: ["--flag"] });
});

it("ignores project configuration files and private per-project Claude servers", async () => {
  const repo = join(home, "repo");
  await fixture(join(repo, ".mcp.json"), '{"mcpServers":{"shared":{"command":"x"}}}');
  await fixture(join(repo, ".codex/config.toml"), '[mcp_servers.project]\ncommand = "x"\n');
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { global: { command: "g" } }, projects: { [repo]: { mcpServers: { private: { command: "p" } } } } }));
  const overview = await service().list(paseo(["claude", "codex", "copilot", "omp"], { roots: [repo] }));
  expect(overview.providers.map(provider => [provider.id, provider.sources.flatMap(source => source.servers.map(server => server.name))])).toEqual([["claude", ["global"]], ["codex", []], ["copilot", []], ["omp", []]]);
  expect(JSON.stringify(overview)).not.toContain("repo");
});

it("switches a Claude user server off and on across every project, leaving projects with their own server alone", async () => {
  const one = join(home, "one"), two = join(home, "two"), own = join(home, "own");
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "x" } }, projects: { [one]: { disabledMcpServers: ["docs"], allowedTools: [] }, [two]: {}, [own]: { mcpServers: { docs: { command: "own" } } } } }, null, 2));
  const api = service(), host = paseo(["claude"]);
  let user = source(await api.list(host), "claude", "~/.claude.json");
  expect(user.servers[0]).toMatchObject({ canToggle: true, enabled: true });
  await api.toggle(host, { provider: "claude", sourceId: user.id, revision: user.revision, name: "docs", enabled: false });
  let value = JSON.parse(await read(join(home, ".claude.json")));
  expect([value.projects[one].disabledMcpServers, value.projects[two].disabledMcpServers, value.projects[own].disabledMcpServers]).toEqual([["docs"], ["docs"], undefined]);
  expect(value.projects[one].allowedTools).toEqual([]);
  user = source(await api.list(host), "claude", "~/.claude.json");
  expect(user.servers[0]!.enabled).toBe(false);
  await api.toggle(host, { provider: "claude", sourceId: user.id, revision: user.revision, name: "docs", enabled: true });
  value = JSON.parse(await read(join(home, ".claude.json")));
  expect([value.projects[one].disabledMcpServers, value.projects[two].disabledMcpServers]).toEqual([[], []]);
});

it("offers no Claude switch before Claude has recorded any project", async () => {
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "x" } } }));
  const user = source(await service().list(paseo(["claude"])), "claude", "~/.claude.json");
  expect(user.servers[0]).toMatchObject({ canToggle: false, enabled: true });
});

it("renames a Claude user server in project disabled lists, but not where a project has its own server of that name", async () => {
  const one = join(home, "one"), two = join(home, "two");
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { command: "x" } }, projects: { [one]: { disabledMcpServers: ["docs"] }, [two]: { mcpServers: { docs: { command: "own" } }, disabledMcpServers: ["docs"] } } }, null, 2));
  const api = service(), host = paseo(["claude"]);
  const user = source(await api.list(host), "claude", "~/.claude.json");
  await api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, originalName: "docs", name: "renamed", server: stdio("x") });
  const value = JSON.parse(await read(join(home, ".claude.json")));
  expect(Object.keys(value.mcpServers)).toEqual(["renamed"]);
  expect(value.projects[one].disabledMcpServers).toEqual(["renamed"]);
  expect(value.projects[two].disabledMcpServers).toEqual(["docs"]);
});

it("reports live status only for default-location Claude, Codex and OpenCode providers", async () => {
  const get = vi.fn(async (family: string) => new Map(family === "claude" ? [["docs", "connected" as const]] : family === "codex" ? [["notion", "needs-auth" as const]] : [["web", "failed" as const]]));
  const api = createNativeConfig({ store: emptyStore, backupDirectory: backups, home, env: {}, status: { get, forget: () => undefined } });
  const result = await api.status(paseo(["claude", "codex", "opencode", "pi", "work-codex"], { overrides: { "work-codex": { extends: "codex", env: { CODEX_HOME: join(home, "work") } } } }), { refresh: true });
  expect(result).toEqual({ providers: { claude: { docs: "connected" }, codex: { notion: "needs-auth" }, opencode: { web: "failed" } } });
  expect(get.mock.calls).toEqual([["claude", true], ["codex", true], ["opencode", true]]);
});

it("refuses read-only files, unknown sources and invalid names, and writes through symlinked folders", async () => {
  await fixture(join(home, ".omp/agent/.mcp.json"), '{"mcpServers":{"compat":{"command":"x"}}}');
  await mkdir(join(home, "dotfiles/codex"), { recursive: true });
  await symlink(join(home, "dotfiles/codex"), join(home, ".codex"));
  const api = service(), host = paseo(["claude", "omp", "codex"]);
  const overview = await api.list(host);
  const compat = source(overview, "omp", "~/.omp/agent/.mcp.json");
  expect(compat).toMatchObject({ writable: false });
  await expect(api.remove(host, { provider: "omp", sourceId: compat.id, revision: compat.revision, name: "compat" })).rejects.toThrow("shown for reference");
  const user = source(overview, "claude", "~/.claude.json");
  await expect(api.save(host, { provider: "claude", sourceId: user.id, revision: user.revision, name: "bad\nname", server: stdio("x") })).rejects.toThrow("server name");
  await expect(api.save(host, { provider: "claude", sourceId: "unknown", revision: "absent", name: "ok", server: stdio("x") })).rejects.toThrow("no longer available");
  const codex = source(overview, "codex", "~/.codex/config.toml");
  await api.save(host, { provider: "codex", sourceId: codex.id, revision: codex.revision, name: "u", server: stdio("x") });
  expect(await read(join(home, "dotfiles/codex/config.toml"))).toContain("[mcp_servers.u]");
  await mkdir(join(home, ".gemini/config"), { recursive: true });
  await symlink(join(home, "missing.json"), join(home, ".gemini/config/mcp_config.json"));
  const g = source(await service().list(paseo(["antigravity"])), "antigravity", "~/.gemini/config/mcp_config.json");
  await expect(service().save(paseo(["antigravity"]), { provider: "antigravity", sourceId: g.id, revision: g.revision, name: "x", server: stdio("x") })).rejects.toThrow("link to a missing file");
});

it("skips a move when the provider file already has that server name and keeps the earlier entry", async () => {
  await fixture(join(home, ".pi/agent/mcp.json"), '{"mcpServers":{"tools":{"command":"mine"}}}');
  const store = await legacyStore([{ name: "tools", providers: ["pi"], enabled: false }]);
  const api = service(store), host = paseo(["pi"]);
  const overview = await api.list(host);
  const { results } = await api.move(host, { revision: overview.legacy!.revision });
  expect(results).toEqual([{ server: "tools", provider: "PI", moved: false, reason: "A different server named tools already exists in this file." }]);
  expect((await store.definitions())[0]!.providers).toEqual(["pi"]);
  expect(JSON.parse(await read(join(home, ".pi/agent/mcp.json"))).mcpServers.tools).toEqual({ command: "mine" });
});

it("moves a switched-off server switched off and resolves custom providers through their base family", async () => {
  const store = await legacyStore([{ name: "tools", providers: ["work-codex"], enabled: false }]);
  const api = service(store), host = paseo(["work-codex"], { overrides: { "work-codex": { extends: "codex", env: { CODEX_HOME: join(home, "work") } } } });
  const overview = await api.list(host);
  expect(overview.providers[0]).toMatchObject({ id: "work-codex", supported: true });
  await api.move(host, { revision: overview.legacy!.revision });
  expect(await read(join(home, "work/config.toml"))).toMatch(/enabled = false/);
  expect(await store.definitions()).toEqual([]);
  expect((await api.list(host)).legacy).toBeNull();
});

it("starts sign-in only for a configured server of a default-location provider", async () => {
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { docs: { type: "http", url: "https://example.test/mcp" } } }));
  const start = vi.fn(async () => ({ url: "https://example.test/authorize" }));
  const forget = vi.fn();
  const api = createNativeConfig({ store: emptyStore, backupDirectory: backups, home, env: {}, status: { get: async () => new Map(), forget }, signIn: { start, stopAll: () => undefined } });
  expect(await api.signIn(paseo(["claude"]), { provider: "claude", name: "docs" })).toEqual({ url: "https://example.test/authorize" });
  expect(start).toHaveBeenCalledWith("claude", "docs");
  expect(forget).toHaveBeenCalledWith("claude");
  await expect(api.signIn(paseo(["claude"]), { provider: "claude", name: "missing" })).rejects.toThrow("not in the provider's configuration");
  await expect(api.signIn(paseo(["pi"]), { provider: "pi", name: "docs" })).rejects.toThrow("from the provider itself");
});
