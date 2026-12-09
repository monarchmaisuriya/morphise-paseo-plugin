import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it } from "vitest";
import { inspectNativeMcps } from "./native-inventory";

let home: string;
beforeEach(async () => { home = await mkdtemp(join(tmpdir(), "native-inventory-")); });
afterEach(async () => { await rm(home, { recursive: true, force: true }); });
async function fixture(path: string, text: string) { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); }
const inspect = (family: string, env: Record<string, string | undefined> = {}, roots: string[] = []) => inspectNativeMcps({ family, home, env, roots });

it("reads Claude declarations without returning connection values", async () => {
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { local: { command: "secret-command", env: { TOKEN: "secret-canary" } } } }));
  const result = await inspect("claude");
  expect(result.supported).toBe(true);
  expect(result.entries).toEqual([{ name: "local", transport: "stdio", source: "~/.claude.json", scope: "user", configured: "enabled" }]);
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("honors Claude home overrides and limits private project entries to registered roots", async () => {
  const root = join(home, "repo"), override = join(home, "claude-work");
  await fixture(join(override, ".claude.json"), JSON.stringify({ mcpServers: { user: { type: "sse", url: "secret-url" } }, projects: { [root]: { mcpServers: { private: { command: "hidden" } } }, "/unregistered-secret": { mcpServers: { unrelated: { command: "hidden" } } } } }));
  await fixture(join(root, ".mcp.json"), '{"mcpServers":{"shared":{"type":"http","url":"hidden"}}}');
  const result = await inspect("claude", { CLAUDE_CONFIG_DIR: override }, [root]);
  expect(result.entries.map(entry => [entry.name, entry.scope])).toEqual([["private", "project"], ["user", "user"], ["shared", "project"]]);
  expect(JSON.stringify(result)).not.toContain("unregistered-secret");
});

it("keeps same-named Claude global and private declarations distinct for every registered project", async () => {
  const first = join(home, "first"), second = join(home, "second");
  await fixture(join(home, ".claude.json"), JSON.stringify({ mcpServers: { same: { command: "hidden" } }, projects: { [first]: { mcpServers: { same: { command: "hidden" } } }, [second]: { mcpServers: { same: { command: "hidden" } } } } }));
  const result = await inspect("claude", {}, [first, second]);
  expect(result.entries.map(entry => [entry.name, entry.source, entry.scope])).toEqual([
    ["same", "~/.claude.json (project ~/first)", "project"],
    ["same", "~/.claude.json (project ~/second)", "project"],
    ["same", "~/.claude.json", "user"],
  ]);
});

it("parses Codex TOML from overridden user home and repository ancestors", async () => {
  const repo = join(home, "repo"), child = join(repo, "packages/app");
  await fixture(join(home, "codex/config.toml"), '[mcp_servers.user]\ncommand = "secret-command"\nenabled = false\n');
  await fixture(join(repo, ".git"), "gitdir: elsewhere");
  await fixture(join(repo, ".codex/config.toml"), '[mcp_servers.project]\nurl = "https://secret.example"\n');
  await mkdir(child, { recursive: true });
  const result = await inspect("codex", { CODEX_HOME: join(home, "codex") }, [child]);
  expect(result.entries).toEqual([
    { name: "user", transport: "stdio", source: "~/codex/config.toml", scope: "user", configured: "disabled" },
    { name: "project", transport: "http", source: "~/repo/.codex/config.toml", scope: "project", configured: "enabled" },
  ]);
});

it("reads both OpenCode versions, JSONC overrides and bounded inline configuration", async () => {
  await fixture(join(home, "xdg/opencode/opencode.jsonc"), '{ // comment\n mcp: { timeout: {startup: 5}, old: {type: "local", command: ["secret"], enabled: false}, servers: {new: {type: "remote", url: "secret", disabled: true}}, }, }');
  await fixture(join(home, "custom/opencode.json"), '{"mcp":{"custom":{"command":["hidden"]}}}');
  await fixture(join(home, "explicit.json"), '{"mcp":{"servers":{"explicit":{"type":"remote","url":"hidden"}}}}');
  const result = await inspect("opencode", { XDG_CONFIG_HOME: join(home, "xdg"), OPENCODE_CONFIG_DIR: join(home, "custom"), OPENCODE_CONFIG: join(home, "explicit.json"), OPENCODE_CONFIG_CONTENT: '{"mcp":{"servers":{"inline":{"type":"local","command":["hidden"]}}}}' });
  expect(result.entries.map(entry => [entry.name, entry.configured, entry.scope])).toEqual([["new", "disabled", "user"], ["old", "disabled", "user"], ["custom", "enabled", "user"], ["explicit", "enabled", "user"], ["inline", "enabled", "inline"]]);
  expect(result.notices.join(" ")).toContain("precedence");
  expect(result.entries[0].source).toBe("~/xdg/opencode/opencode.jsonc (v2 layout)");
  expect(result.entries[1].source).toBe("~/xdg/opencode/opencode.jsonc (v1 layout)");
  expect(JSON.stringify(result)).not.toContain("hidden");
});

it.each(["opencode-v1", "opencode-v2"])("supports the %s family identifier", async family => {
  await fixture(join(home, ".config/opencode/opencode.json"), '{"mcp":{"servers":{"named":{"type":"local","command":["hidden"]}}}}');
  expect((await inspect(family)).entries[0].name).toBe("named");
});

it("reads Pi overridden home and alternate map without evaluating commands", async () => {
  const marker = join(home, "executed");
  await fixture(join(home, "pi/mcp.json"), JSON.stringify({ "mcp-servers": { adapter: { command: `touch ${marker}`, env: { TOKEN: "!secret-helper" } } } }));
  const result = await inspect("pi", { PI_CODING_AGENT_DIR: join(home, "pi") });
  expect(result.entries).toEqual([{ name: "adapter", transport: "stdio", source: "~/pi/mcp.json", scope: "user", configured: "enabled" }]);
  await expect(access(marker)).rejects.toMatchObject({ code: "ENOENT" });
  expect(JSON.stringify(result)).not.toContain("secret-helper");
});

it("uses OMP named profiles and per-file disable precedence", async () => {
  await fixture(join(home, ".omp/profiles/work/agent/mcp.json"), '{"mcpServers":{"blocked":{"command":"hidden","enabled":false},"allowed":{"url":"hidden","enabled":false}},"enabledServers":["blocked","allowed"],"disabledServers":["blocked"]}');
  await fixture(join(home, "ignored/mcp.json"), '{"mcpServers":{"wrong":{"command":"hidden"}}}');
  const result = await inspect("omp", { OMP_PROFILE: "work", PI_CODING_AGENT_DIR: join(home, "ignored") });
  expect(result.entries.map(entry => [entry.name, entry.configured])).toEqual([["blocked", "disabled"], ["allowed", "enabled"]]);
  expect(result.entries[0].source).toBe("~/.omp/profiles/work/agent/mcp.json");
});

it("honors OMP config root, default agent override and compatibility files", async () => {
  await fixture(join(home, "config/agent/.mcp.json"), '{"mcpServers":{"alternate":{"type":"sse","url":"hidden"}}}');
  expect((await inspect("omp", { PI_CONFIG_DIR: "config" })).entries[0].transport).toBe("sse");
  await fixture(join(home, "agent/mcp.json"), '{"mcpServers":{"override":{"command":"hidden"}}}');
  expect((await inspect("omp", { OMP_PROFILE: "", PI_PROFILE: "other", PI_CODING_AGENT_DIR: join(home, "agent") })).entries[0].name).toBe("override");
});

it("uses an absolute OMP config root without prepending home", async () => {
  await fixture(join(home, "absolute-omp/agent/mcp.json"), '{"mcpServers":{"absolute":{"command":"hidden"}}}');
  const result = await inspect("omp", { PI_CONFIG_DIR: join(home, "absolute-omp") });
  expect(result.entries).toEqual([{ name: "absolute", transport: "stdio", source: "~/absolute-omp/agent/mcp.json", scope: "user", configured: "enabled" }]);
});

it("reads Copilot user and bare project maps and applies its settings denylist", async () => {
  const repo = join(home, "repo");
  await fixture(join(home, "copilot/mcp-config.json"), '{"mcpServers":{"blocked":{"type":"local","command":"hidden"}}}');
  await fixture(join(home, "copilot/settings.json"), '{"disabledMcpServers":["blocked"]}');
  await fixture(join(repo, ".github/mcp.json"), '{/* comment */ "remote":{"type":"sse","url":"hidden"},}');
  const result = await inspect("copilot", { COPILOT_HOME: join(home, "copilot") }, [repo]);
  expect(result.entries.map(entry => [entry.name, entry.transport, entry.configured])).toEqual([["blocked", "stdio", "disabled"], ["remote", "sse", "enabled"]]);
});

it("reads Antigravity global and workspace declarations", async () => {
  await fixture(join(home, ".gemini/config/mcp_config.json"), '{"mcpServers":{"remote":{"serverUrl":"secret","disabled":true}}}');
  await fixture(join(home, "repo/.agents/mcp_config.json"), '{"mcpServers":{"local":{"command":"hidden"}}}');
  const result = await inspect("antigravity", {}, [join(home, "repo")]);
  expect(result.entries.map(entry => [entry.name, entry.transport, entry.configured])).toEqual([["remote", "http", "disabled"], ["local", "stdio", "enabled"]]);
});

it("reads Muse XDG and project maps with unknown omitted enablement", async () => {
  await fixture(join(home, "xdg/muse/settings.json"), '{"schema_version":1,"mcp_servers":{"native":{"transport":"streamable_http","url":"hidden"},"off":{"transport":"stdio","command":"hidden","enabled":false}}}');
  await fixture(join(home, "repo/.mcp.json"), '{"mcpServers":{"compatible":{"type":"http","url":"hidden","enabled":true}}}');
  const result = await inspect("muse", { XDG_CONFIG_HOME: join(home, "xdg") }, [join(home, "repo")]);
  expect(result.entries.map(entry => [entry.name, entry.transport, entry.configured])).toEqual([["native", "http", "unknown"], ["off", "stdio", "disabled"], ["compatible", "http", "enabled"]]);
});

it("keeps duplicate names across files but inspects each source only once", async () => {
  const root = join(home, "repo");
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"same":{"command":"hidden"}}}');
  await fixture(join(root, ".mcp.json"), '{"mcpServers":{"same":{"command":"hidden"}}}');
  const result = await inspect("claude", {}, [root, root]);
  expect(result.entries.map(entry => entry.source)).toEqual(["~/.claude.json", "~/repo/.mcp.json"]);
});

it("warns on malformed maps and entries while retaining valid siblings", async () => {
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"bad":42,"good":{"command":"hidden"}}}');
  const result = await inspect("claude");
  expect(result.entries.map(entry => entry.name)).toEqual(["good"]);
  expect(result.notices.join(" ")).toContain("invalid shape");
  await fixture(join(home, ".claude.json"), '{"mcpServers":[]}');
  expect((await inspect("claude")).notices.join(" ")).toContain("invalid shape");
});

it("does not expose parser text, URLs, commands, headers or environment values", async () => {
  await fixture(join(home, ".claude.json"), '{"secret-parse-canary":broken}');
  expect(JSON.stringify(await inspect("claude"))).not.toContain("secret-parse-canary");
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"safe":{"url":"secret-url-canary","headers":{"Authorization":"secret-header-canary"},"env":{"TOKEN":"secret-env-canary"},"description":"secret-description-canary"}}}');
  const result = await inspect("claude");
  expect(Object.keys(result.entries[0])).toEqual(["name", "transport", "source", "scope", "configured"]);
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("rejects oversized files and inline content without changing native files", async () => {
  const path = join(home, ".claude.json"), text = " ".repeat(1024 * 1024 + 1);
  await fixture(path, text);
  const result = await inspect("claude");
  expect(result.entries).toEqual([]);
  expect(result.notices.join(" ")).toContain("1 MiB");
  expect(await readFile(path, "utf8")).toBe(text);
  expect((await inspect("opencode", { OPENCODE_CONFIG_CONTENT: text })).notices.join(" ")).toContain("1 MiB");
});

it("skips nonregular files and does not expand file references", async () => {
  await mkdir(join(home, ".claude.json"));
  expect((await inspect("claude")).notices.join(" ")).toContain("regular file");
  await fixture(join(home, ".config/opencode/opencode.json"), '{"mcp":"{file:secret-canary}"}');
  expect(JSON.stringify(await inspect("opencode"))).not.toContain("secret-canary");
});

it("does not search ancestors without a Git boundary or traverse beyond that boundary", async () => {
  const parent = join(home, "parent"), repo = join(parent, "repo"), child = join(repo, "child");
  await fixture(join(parent, ".mcp.json"), '{"mcpServers":{"outside":{"command":"hidden"}}}');
  await fixture(join(repo, ".mcp.json"), '{"mcpServers":{"inside":{"command":"hidden"}}}');
  await mkdir(child);
  expect((await inspect("claude", {}, [child])).entries).toEqual([]);
  await fixture(join(repo, ".git"), "gitdir: elsewhere");
  expect((await inspect("claude", {}, [child])).entries.map(entry => entry.name)).toEqual(["inside"]);
});

it("caps source reads and rejects relative override values", async () => {
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"safe":{"command":"hidden"}}}');
  const result = await inspectNativeMcps({ family: "claude", home, env: {}, roots: [], maxSources: 0 });
  expect(result.entries).toEqual([]);
  expect(result.notices.join(" ")).toContain("source limit");
  expect((await inspect("codex", { CODEX_HOME: "relative-secret" })).notices.join(" ")).toContain("Relative");
});

it("supports absent known configurations and marks unknown families unsupported", async () => {
  expect(await inspect("not-a-provider")).toEqual({ entries: [], notices: ["Native configuration adapter is not supported."], supported: false });
  expect((await inspect("codex")).supported).toBe(true);
  expect((await inspect("codex")).entries).toEqual([]);
});

it("shares remaining byte and source limits across inspections", async () => {
  const text = '{"mcpServers":{"one":{"command":"hidden"}}}';
  await fixture(join(home, ".claude.json"), text);
  await fixture(join(home, ".gemini/config/mcp_config.json"), text);
  const budget = { bytes: Buffer.byteLength(text), sources: 1000, deadline: Date.now() + 10000 };
  const first = await inspectNativeMcps({ family: "claude", home, env: {}, roots: [], budget });
  const second = await inspectNativeMcps({ family: "antigravity", home, env: {}, roots: [], budget });
  expect(first.entries).toHaveLength(1);
  expect(budget.bytes).toBe(0);
  expect(second.entries).toEqual([]);
  expect(second.notices.join(" ")).toContain("total byte limit");
  const exhausted = await inspectNativeMcps({ family: "claude", home, env: {}, roots: [], budget: { bytes: 1000, sources: 0, deadline: Date.now() + 10000 } });
  expect(exhausted.notices.join(" ")).toContain("source limit");
});

it("reports deadline exhaustion before reading files", async () => {
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"unread":{"command":"hidden"}}}');
  const result = await inspectNativeMcps({ family: "claude", home, env: {}, roots: [], budget: { bytes: 1000, sources: 10, deadline: 0 } });
  expect(result.entries).toEqual([]);
  expect(result.notices.join(" ")).toContain("deadline");
});

it("rejects object depth and node count excess without exposing contents", async () => {
  const depth = '{"nested":'.repeat(66) + '"secret-depth-canary"' + '}'.repeat(66);
  await fixture(join(home, ".claude.json"), depth);
  expect((await inspect("claude")).notices.join(" ")).toContain("complexity limit");
  await fixture(join(home, ".claude.json"), JSON.stringify({ irrelevant: Array(100001).fill(0) }));
  expect((await inspect("claude")).notices.join(" ")).toContain("complexity limit");
});

it("rejects unsafe TOML keys with a fixed parse notice", async () => {
  await fixture(join(home, ".codex/config.toml"), '[mcp_servers.__proto__]\ncommand = "secret-unsafe-canary"\n');
  const result = await inspect("codex");
  expect(result.entries).toEqual([]);
  expect(result.notices.join(" ")).toContain("could not be parsed");
  expect(JSON.stringify(result)).not.toContain("secret-unsafe-canary");
});

it("rejects a file larger than the shared remaining bytes", async () => {
  await fixture(join(home, ".claude.json"), '{"mcpServers":{"too-large":{"command":"hidden"}}}');
  const result = await inspectNativeMcps({ family: "claude", home, env: {}, roots: [], budget: { bytes: 5, sources: 10, deadline: Date.now() + 10000 } });
  expect(result.entries).toEqual([]);
  expect(result.notices.join(" ")).toContain("total byte limit");
});
