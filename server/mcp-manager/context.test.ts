import { expect, it, vi } from "vitest";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { bounded, hostContext, nativeContext } from "./context";

function sdk(entries = [{ provider: "claude", label: "Claude", status: "ready", enabled: true }], overrides: Record<string, unknown> = {}) {
  const api = {
    providers: { snapshot: vi.fn(async () => ({ entries })) },
    config: { get: vi.fn(async () => ({ config: { providers: overrides, secret: "secret-config" } })) },
    workspaces: { list: vi.fn(async (_options?: unknown) => ({ entries: [] as { workspaceDirectory?: string; projectRootPath: string }[], pageInfo: { hasMore: false, nextCursor: null as string | null } })) },
    projects: { list: vi.fn(async () => ({ projects: [] as { projectRootPath: string }[] })) },
  };
  return { api, paseo: api as unknown as PluginHandlerContext["paseo"] };
}
const context = (paseo: PluginHandlerContext["paseo"], env: Record<string, string> = {}, extraProviders?: string[]) => hostContext(paseo, { home: "/fixture", env, deadline: Date.now() + 10_000, extraProviders });

it("inherits directory context ancestor first and strips every value outside the provider's own keys", async () => {
  const { paseo } = sdk([{ provider: "child", label: "Child", status: "ready", enabled: true }], { child: { extends: "parent", env: { CODEX_HOME: "/child", TOKEN: "secret-child" } }, parent: { extends: "codex", env: { CODEX_HOME: "/parent", HOME: "/profile", XDG_CONFIG_HOME: "/config", PASSWORD: "secret-parent" } } });
  const result = await context(paseo, { CODEX_HOME: "/base", COPILOT_HOME: "/copilot", KEY: "secret-base" });
  expect(result.providers[0]).toMatchObject({ id: "child", family: "codex", home: "/profile", env: { CODEX_HOME: "/child", HOME: "/profile" } });
  expect(result.providers[0]!.env).not.toHaveProperty("XDG_CONFIG_HOME");
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it.each([{ custom: { extends: "custom" } }, { custom: { extends: "claude", command: ["secret-wrapper"] } }, { custom: { extends: "claude", env: { CLAUDE_CONFIG_DIR: "relative" } } }, { custom: { extends: "claude", options: { extraArgs: { settings: "secret-path" } } } }])("does not guess files for cyclic inheritance or custom launch configuration", async overrides => {
  const { paseo } = sdk([{ provider: "custom", label: "Custom", status: "ready", enabled: true }], overrides);
  const result = await context(paseo);
  expect(result.providers[0]!.family).toBeUndefined();
  expect(result.providers[0]!.notices).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("leaves unknown providers without a family and without a notice of their own", async () => {
  const { paseo } = sdk([{ provider: "acp", label: "ACP", status: "unavailable", enabled: true }]);
  expect((await context(paseo)).providers[0]).toMatchObject({ id: "acp", available: false, notices: [] });
});

it("uses workspace and project roots, paginates workspaces and deduplicates", async () => {
  const { api, paseo } = sdk();
  api.workspaces.list.mockResolvedValueOnce({ entries: [{ workspaceDirectory: "/worktree", projectRootPath: "/repo" }], pageInfo: { hasMore: true, nextCursor: "next" } }).mockResolvedValueOnce({ entries: [{ projectRootPath: "/other" }], pageInfo: { hasMore: false, nextCursor: null } });
  api.projects.list.mockResolvedValue({ projects: [{ projectRootPath: "/repo" }, { projectRootPath: "/project-only" }] });
  expect((await context(paseo)).roots.sort()).toEqual(["/other", "/project-only", "/repo", "/worktree"]);
  expect(api.workspaces.list).toHaveBeenNthCalledWith(2, { page: { limit: 100, cursor: "next" } });
});

it.each([".omp", "config"])("allows a bounded home-relative OMP configuration root", async root => {
  const { paseo } = sdk([{ provider: "omp", label: "OMP", status: "ready", enabled: true }], { omp: { env: { PI_CONFIG_DIR: root } } });
  expect((await context(paseo)).providers[0]).toMatchObject({ family: "omp", env: { PI_CONFIG_DIR: root } });
});

it("rejects a relative Pi root that escapes home and ignores other families' relative values", async () => {
  expect(nativeContext("omp", { omp: { env: { PI_CONFIG_DIR: "../outside" } } }, {}).family).toBeUndefined();
  expect(nativeContext("claude", {}, { PI_CONFIG_DIR: "../bad", CODEX_HOME: "relative", XDG_CONFIG_HOME: "relative" })).toMatchObject({ family: "claude", env: {} });
});

it("keeps provider options visible as a notice and rejects inheritance longer than ten links", async () => {
  expect(nativeContext("codex", { codex: { options: { approval_policy: "on-request" } } }, {}).optionsNotice).toContain("not evaluated");
  const chain = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`alias-${index}`, { extends: index === 11 ? "claude" : `alias-${index + 1}` }]));
  expect(nativeContext("alias-0", chain, {}).family).toBeUndefined();
});

it("adds providers only referenced by earlier Morphise servers and bounds roots and providers", async () => {
  const { api, paseo } = sdk(Array.from({ length: 201 }, (_, index) => ({ provider: `provider-${index}`, label: "P", status: "ready", enabled: true })));
  api.projects.list.mockResolvedValue({ projects: Array.from({ length: 101 }, (_, index) => ({ projectRootPath: `/repo-${index}` })) });
  const result = await context(paseo, {}, ["gone"]);
  expect(result.providers).toHaveLength(200);
  expect(result.roots).toHaveLength(100);
  expect(result.notices).toContain("Only the first 100 project folders are shown.");
  const small = sdk();
  expect((await context(small.paseo, {}, ["gone"])).providers.map(item => [item.id, item.available])).toEqual([["claude", true], ["gone", false]]);
});

it("reports an unreadable daemon configuration without locating files", async () => {
  const { api, paseo } = sdk();
  api.config.get.mockRejectedValue(new Error("secret-config-failure"));
  const result = await context(paseo);
  expect(result.providers[0]!.family).toBeUndefined();
  expect(result.notices.join(" ")).toContain("Daemon configuration is unavailable");
  expect(JSON.stringify(result)).not.toContain("secret-");
});

it("ends a hanging host call at the deadline", async () => {
  vi.useFakeTimers();
  try {
    const pending = bounded(Date.now() + 10_000, () => new Promise(() => {}));
    const settled = expect(pending).rejects.toThrow("deadline");
    await vi.advanceTimersByTimeAsync(10_000);
    await settled;
  } finally { vi.useRealTimers(); }
});
