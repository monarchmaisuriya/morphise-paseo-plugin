import { expect, it, vi } from "vitest";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { McpList } from "../../shared/mcp-manager";
import { mcpInventorySchema } from "../../shared/mcp-inventory";
import { createMcpInventory } from "./inventory";
import type { inspectNativeMcps } from "./native-inventory";

const declaration = { name: "native", transport: "stdio" as const, source: "~/.config/native", scope: "user" as const, configured: "enabled" as const };
const managed: McpList = { revision: "test", servers: [{ id: "test", name: "owned", enabled: true, providers: ["claude"], transport: "http", command: "secret-command", args: ["secret-arg"], url: "https://secret-url", envKeys: ["secret-key"], headerKeys: ["secret-header"] }] };
function sdk(entries = [{ provider: "claude", label: "Claude", status: "ready", enabled: true }], overrides: Record<string, unknown> = {}) {
  const api = {
    providers: { snapshot: vi.fn(async () => ({ entries })) },
    config: { get: vi.fn(async () => ({ config: { providers: overrides, secret: "secret-config" } })) },
    workspaces: { list: vi.fn(async (_options?: unknown) => ({ entries: [] as { workspaceDirectory?: string; projectRootPath: string }[], pageInfo: { hasMore: false, nextCursor: null as string | null } })) },
    projects: { list: vi.fn(async () => ({ projects: [] as { projectRootPath: string }[] })) },
  };
  return { api, paseo: api as unknown as PluginHandlerContext["paseo"] };
}
function inspector() { return vi.fn<typeof inspectNativeMcps>(async () => ({ supported: true, entries: [declaration], notices: [] })); }

it("combines native and managed declarations without connection values", async () => {
  const { paseo } = sdk(), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => managed, home: "/fixture", env: {}, inspect })(paseo);
  expect(result.providers[0]).toEqual({ id: "claude", label: "Claude", available: true, coverage: "partial", entries: [{ name: "owned", transport: "http", source: "Morphise managed", scope: "managed", configured: "enabled" }, declaration], notices: expect.any(Array) });
  expect(JSON.stringify(result)).not.toContain("secret-");
  expect(mcpInventorySchema.safeParse(result).success).toBe(true);
  expect(result.notices).toHaveLength(5);
});

it("inspects native declarations when the managed store is empty", async () => {
  const { paseo } = sdk();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect: inspector() })(paseo);
  expect(result.providers[0].entries).toEqual([declaration]);
});

it("inherits directory context ancestor first and strips all non-allowlisted environment values", async () => {
  const { paseo } = sdk([{ provider: "child", label: "Child", status: "ready", enabled: true }], { child: { extends: "parent", env: { CODEX_HOME: "/child", TOKEN: "secret-child" } }, parent: { extends: "codex", env: { CODEX_HOME: "/parent", HOME: "/profile", XDG_CONFIG_HOME: "/config", PASSWORD: "secret-parent" } } });
  const inspect = inspector();
  await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: { CODEX_HOME: "/base", COPILOT_HOME: "/copilot", KEY: "secret-base" }, inspect })(paseo);
  expect(inspect.mock.calls[0][0]).toMatchObject({ family: "codex", home: "/profile", env: { CODEX_HOME: "/child", HOME: "/profile" } });
  expect(inspect.mock.calls[0][0].env).not.toHaveProperty("XDG_CONFIG_HOME");
  expect(inspect.mock.calls[0][0].env).not.toHaveProperty("COPILOT_HOME");
  expect(JSON.stringify(inspect.mock.calls)).not.toContain("secret-");
});

it("retains every provider and managed rows when native context cannot be read", async () => {
  const { api, paseo } = sdk(), inspect = inspector();
  api.config.get.mockRejectedValue(new Error("secret-config-failure"));
  const result = await createMcpInventory({ managed: async () => managed, env: {}, inspect })(paseo);
  expect(result.providers[0]).toMatchObject({ id: "claude", coverage: "partial", entries: [{ name: "owned", source: "Morphise managed" }] });
  expect(result.notices).toContain("Daemon configuration is unavailable; native provider context could not be established.");
  expect(inspect).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("keeps unknown providers visible without guessing a native family", async () => {
  const { paseo } = sdk([{ provider: "unknown", label: "Unknown", status: "unavailable", enabled: true }]), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers[0]).toMatchObject({ id: "unknown", available: false, coverage: "unsupported", entries: [] });
  expect(inspect).not.toHaveBeenCalled();
});

it.each([{ custom: { extends: "custom" } }, { custom: { extends: "claude", command: ["secret-wrapper"] } }, { custom: { extends: "claude", env: { CLAUDE_CONFIG_DIR: "relative" } } }, { custom: { extends: "claude", options: { extraArgs: { settings: "secret-path" } } } }])("does not guess context for cyclic inheritance or custom launch configuration", async overrides => {
  const { paseo } = sdk([{ provider: "custom", label: "Custom", status: "ready", enabled: true }], overrides), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers[0].coverage).toBe("unsupported");
  expect(inspect).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("uses actual SDK root fields, paginates workspaces and deduplicates registered projects", async () => {
  const { api, paseo } = sdk(), inspect = inspector();
  api.workspaces.list.mockResolvedValueOnce({ entries: [{ workspaceDirectory: "/worktree", projectRootPath: "/repo" }], pageInfo: { hasMore: true, nextCursor: "next" } }).mockResolvedValueOnce({ entries: [{ projectRootPath: "/other" }], pageInfo: { hasMore: false, nextCursor: null } });
  api.projects.list.mockResolvedValue({ projects: [{ projectRootPath: "/repo" }, { projectRootPath: "/project-only" }] });
  await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(inspect.mock.calls[0][0].roots.sort()).toEqual(["/other", "/project-only", "/repo", "/worktree"]);
  expect(api.workspaces.list).toHaveBeenNthCalledWith(2, { page: { limit: 100, cursor: "next" } });
});

it.each([".omp", "config"])("allows a bounded home-relative OMP configuration root without guessing another directory", async root => {
  const { paseo } = sdk([{ provider: "omp", label: "OMP", status: "ready", enabled: true }], { omp: { env: { PI_CONFIG_DIR: root } } }), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), home: "/fixture", env: {}, inspect })(paseo);
  expect(inspect.mock.calls[0][0]).toMatchObject({ family: "omp", home: "/fixture", env: { PI_CONFIG_DIR: root } });
  expect(result.providers[0]).toMatchObject({ coverage: "partial", entries: [declaration] });
});

it("does not pass irrelevant inherited relative configuration roots to another family", async () => {
  const { paseo } = sdk([{ provider: "claude", label: "Claude", status: "ready", enabled: true }]), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: { PI_CONFIG_DIR: "../bad", CODEX_HOME: "relative", XDG_CONFIG_HOME: "relative" }, inspect })(paseo);
  expect(inspect.mock.calls[0][0].env).toEqual({});
  expect(result.providers[0]).toMatchObject({ coverage: "partial", entries: [declaration] });
});

it("rejects a relative Pi root that escapes home", async () => {
  const { paseo } = sdk([{ provider: "omp", label: "OMP", status: "ready", enabled: true }], { omp: { env: { PI_CONFIG_DIR: "../outside" } } }), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers[0].coverage).toBe("unsupported");
  expect(inspect).not.toHaveBeenCalled();
});

it.each([{}, { approval_policy: "on-request", sandbox_mode: "workspace-write" }])("inspects known sources with partial coverage when ordinary provider options are present", async options => {
  const { paseo } = sdk([{ provider: "codex", label: "Codex", status: "ready", enabled: true }], { codex: { options } }), inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers[0]).toMatchObject({ coverage: "partial", entries: [declaration] });
  expect(result.providers[0].notices).toContain("Provider options are not evaluated; known native configuration sources are inspected but effective launch configuration remains partial.");
});

it("coalesces concurrent refreshes but does not cache a completed scan", async () => {
  const { api, paseo } = sdk(), inspect = inspector();
  const read = createMcpInventory({ managed: async () => managed, env: {}, inspect });
  const first = read(paseo), second = read(paseo);
  expect(first).toBe(second);
  await Promise.all([first, second]);
  expect(api.providers.snapshot).toHaveBeenCalledTimes(1);
  await read(paseo);
  expect(api.providers.snapshot).toHaveBeenCalledTimes(2);
});

it("bounds providers, aggregate declarations and registered roots with explicit notices", async () => {
  const { api, paseo } = sdk(Array.from({ length: 201 }, (_, index) => ({ provider: `provider-${index}`, label: "Provider", status: "ready", enabled: true })), Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`provider-${index}`, { extends: "claude" }])));
  api.projects.list.mockResolvedValue({ projects: Array.from({ length: 101 }, (_, index) => ({ projectRootPath: `/repo-${index}` })) });
  const inspect = vi.fn<typeof inspectNativeMcps>(async () => ({ supported: true, entries: Array.from({ length: 2001 }, () => declaration), notices: [] }));
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers).toHaveLength(200);
  expect(result.providers.flatMap(group => group.entries)).toHaveLength(2000);
  expect(inspect.mock.calls[0][0].roots).toHaveLength(100);
  expect(result.notices).toContain("Provider limit reached (200); inventory is partial.");
  expect(result.notices).toContain("Declaration output limit reached (2000); inventory is partial.");
  expect(mcpInventorySchema.safeParse(result).success).toBe(true);
});

it("shares a single per-source read budget across provider inspections", async () => {
  const { paseo } = sdk([{ provider: "claude", label: "Claude", status: "ready", enabled: true }, { provider: "codex", label: "Codex", status: "ready", enabled: true }]);
  const inspect = inspector();
  await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  const first = inspect.mock.calls[0][0] as Parameters<typeof inspectNativeMcps>[0] & { budget: { bytes: number; sources: number; deadline: number } };
  const second = inspect.mock.calls[1][0] as typeof first;
  expect(first.budget).toBe(second.budget);
  expect(first.budget).toMatchObject({ bytes: 8388608, sources: 1000 });
  expect(first.maxSources).toBe(1000);
});

it("stops inspecting providers when the native worker exhausts the shared source budget", async () => {
  const { paseo } = sdk([{ provider: "claude", label: "Claude", status: "ready", enabled: true }, { provider: "codex", label: "Codex", status: "ready", enabled: true }]);
  const inspect = vi.fn<typeof inspectNativeMcps>(async input => { input.budget!.sources = 0; return { supported: true, entries: [declaration], notices: [] }; });
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(inspect).toHaveBeenCalledTimes(1);
  expect(result.providers[1]).toMatchObject({ id: "codex", coverage: "partial", entries: [] });
  expect(result.providers[1].notices).toContain("Shared inventory budget reached; native inspection was not completed.");
});

it("keeps managed declarations when native inspection fails without returning the error", async () => {
  const { paseo } = sdk();
  const inspect = vi.fn<typeof inspectNativeMcps>(async () => { throw new Error("secret-native-error"); });
  const result = await createMcpInventory({ managed: async () => managed, env: {}, inspect })(paseo);
  expect(result.providers[0]).toMatchObject({ coverage: "failed", entries: [{ name: "owned" }] });
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("rejects inheritance chains longer than ten links", async () => {
  const { paseo } = sdk([{ provider: "alias-0", label: "Alias", status: "ready", enabled: true }], Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`alias-${index}`, { extends: index === 11 ? "claude" : `alias-${index + 1}` }])));
  const inspect = inspector();
  const result = await createMcpInventory({ managed: async () => ({ revision: "empty", servers: [] }), env: {}, inspect })(paseo);
  expect(result.providers[0].coverage).toBe("unsupported");
  expect(inspect).not.toHaveBeenCalled();
});

it("ends a hanging native inspection at the shared deadline and preserves managed rows", async () => {
  vi.useFakeTimers();
  try {
    const { paseo } = sdk();
    const inspect = vi.fn<typeof inspectNativeMcps>(() => new Promise(() => {}));
    const pending = createMcpInventory({ managed: async () => managed, env: {}, inspect })(paseo);
    await vi.advanceTimersByTimeAsync(10_000);
    const result = await pending;
    expect(result.providers[0]).toMatchObject({ coverage: "failed", entries: [{ name: "owned" }] });
  } finally { vi.useRealTimers(); }
});
