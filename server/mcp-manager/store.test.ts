import { createHash } from "node:crypto";
import { fork } from "node:child_process";
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it } from "vitest";
import { build } from "esbuild";
import type { McpSave } from "../../shared/mcp-manager";
import { createMcpStore } from "./store";

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "mcp-store-")); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const input = (overrides: Partial<McpSave> = {}): McpSave => ({ revision: "empty", name: "example", enabled: true, providers: ["fake"], transport: "stdio", command: overrides.transport && overrides.transport !== "stdio" ? "" : "node", args: [], url: "", env: { TOKEN: "dummy-secret" }, headers: {}, ...overrides });

it("reads managed inventory without creating storage or changing permissions", async () => {
  const absent = join(root, "absent");
  expect(await createMcpStore(absent).inventory()).toEqual({ revision: "empty", servers: [] });
  expect(await readdir(root)).toEqual([]);
  const dir = join(root, "existing"), store = createMcpStore(dir);
  const saved = await store.save(input());
  await chmod(dir, 0o755);
  await chmod(join(dir, "servers.json"), 0o644);
  expect(await createMcpStore(dir).inventory()).toEqual(saved);
  expect((await lstat(dir)).mode & 0o777).toBe(0o755);
  expect((await lstat(join(dir, "servers.json"))).mode & 0o777).toBe(0o644);
});

it("persists private definitions and returns only secret keys across restart", async () => {
  const dir = join(root, "private"), store = createMcpStore(dir);
  expect(await store.list()).toEqual({ revision: "empty", servers: [] });
  const result = await store.save(input());
  expect(result.servers).toHaveLength(1);
  expect(result.servers[0]).toMatchObject({ name: "example", envKeys: ["TOKEN"], headerKeys: [] });
  expect(JSON.stringify(result)).not.toContain("dummy-secret");
  expect(await createMcpStore(dir).list()).toEqual(result);
  expect((await store.definitions())[0].env).toEqual({ TOKEN: "dummy-secret" });
  expect((await lstat(dir)).mode & 0o777).toBe(0o700);
  expect((await lstat(join(dir, "servers.json"))).mode & 0o777).toBe(0o600);
  expect(result.revision).toBe(createHash("sha256").update(await readFile(join(dir, "servers.json"))).digest("hex"));
  expect(await readdir(dir)).toEqual(["servers.json"]);
});

it("keeps only submitted secret keys and retains null values by exact key", async () => {
  const store = createMcpStore(root), first = await store.save(input({ env: { TOKEN: "dummy-secret", OLD: "discard" } }));
  const result = await store.save(input({ id: first.servers[0].id, revision: first.revision, env: { TOKEN: null, NEW: "replacement" } }));
  expect(result.servers[0].envKeys).toEqual(["TOKEN", "NEW"]);
  expect((await store.definitions())[0].env).toEqual({ TOKEN: "dummy-secret", NEW: "replacement" });
  await expect(store.save(input({ id: first.servers[0].id, revision: result.revision, env: { MISSING: null } }))).rejects.toThrow("retained MCP value");
  expect(await store.list()).toEqual(result);
});

it("clears irrelevant transport values and cannot retain secrets across transports", async () => {
  const store = createMcpStore(root), first = await store.save(input());
  const remote = await store.save(input({ id: first.servers[0].id, revision: first.revision, transport: "http", url: "https://example.com/mcp", env: {}, headers: { Authorization: "dummy-header" } }));
  expect((await store.definitions())[0]).toMatchObject({ command: "", args: [], env: {}, headers: { Authorization: "dummy-header" } });
  expect(JSON.stringify(remote)).not.toContain("dummy-header");
  await expect(store.save(input({ id: remote.servers[0].id, revision: remote.revision, env: { TOKEN: null } }))).rejects.toThrow("Connection details changed. Replace or remove saved values before saving.");
  const local = await store.save(input({ id: remote.servers[0].id, revision: remote.revision }));
  expect(local.servers[0]).toMatchObject({ headerKeys: [], url: "" });
});

it("retains remote headers only with the same exact spelling", async () => {
  const store = createMcpStore(root), first = await store.save(input({ transport: "sse", url: "http://localhost:3000/mcp", env: {}, headers: { Authorization: "dummy-header" } }));
  const saved = await store.save(input({ id: first.servers[0].id, revision: first.revision, transport: "sse", url: "http://localhost:3000/mcp", env: {}, headers: { Authorization: null } }));
  expect((await store.definitions())[0].headers).toEqual({ Authorization: "dummy-header" });
  await expect(store.save(input({ id: first.servers[0].id, revision: saved.revision, transport: "sse", url: "http://localhost:3000/mcp", env: {}, headers: { authorization: null } }))).rejects.toThrow("retained MCP value");
});

it("rejects retaining headers after a URL change without changing disk", async () => {
  const store = createMcpStore(root), first = await store.save(input({ transport: "http", url: "https://example.com/mcp", env: {}, headers: { Authorization: "dummy-header" } }));
  const before = await readFile(join(root, "servers.json"));
  await expect(store.save(input({ id: first.servers[0].id, revision: first.revision, transport: "http", url: "https://other.example/mcp", env: {}, headers: { Authorization: null } }))).rejects.toThrow("Connection details changed. Replace or remove saved values before saving.");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
  const changed = await store.save(input({ id: first.servers[0].id, revision: first.revision, transport: "http", url: "https://other.example/mcp", env: {}, headers: { Authorization: "replacement" } }));
  expect(changed.servers[0].url).toBe("https://other.example/mcp");
  expect((await store.definitions())[0].headers).toEqual({ Authorization: "replacement" });
});

it.each([{ command: "other-command" }, { args: ["other-destination"] }])("rejects retaining environment values after stdio destination change %#", async (overrides) => {
  const store = createMcpStore(root), first = await store.save(input());
  const before = await readFile(join(root, "servers.json"));
  await expect(store.save(input({ id: first.servers[0].id, revision: first.revision, ...overrides, env: { TOKEN: null } }))).rejects.toThrow("Connection details changed. Replace or remove saved values before saving.");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
  const changed = await store.save(input({ id: first.servers[0].id, revision: first.revision, ...overrides, env: { TOKEN: "replacement" } }));
  expect(changed.servers[0]).toMatchObject(overrides);
  expect((await store.definitions())[0].env).toEqual({ TOKEN: "replacement" });
});

it("serializes separate handles and recovers after a rejected mutation", async () => {
  const store = createMcpStore(root), other = createMcpStore(root);
  const results = await Promise.allSettled([store.save(input()), other.save(input({ name: "second" }))]);
  expect(results[0].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({ status: "rejected", reason: expect.objectContaining({ message: expect.stringContaining("changed elsewhere") }) });
  const current = await store.list();
  await expect(store.remove({ id: current.servers[0].id, revision: "empty" })).rejects.toThrow("changed elsewhere");
  const removed = await other.remove({ id: current.servers[0].id, revision: current.revision });
  expect(removed.servers).toEqual([]);
  expect(removed.revision).not.toBe("empty");
});

it("rejects an existing lock without removing it or blocking atomic reads", async () => {
  const store = createMcpStore(root), first = await store.save(input());
  const before = await readFile(join(root, "servers.json"));
  await writeFile(join(root, "servers.lock"), "existing-lock", { mode: 0o600 });
  await expect(store.save(input({ revision: first.revision, name: "second" }))).rejects.toThrow("MCP configuration has an active or interrupted update. See README lock recovery before retrying.");
  await expect(store.remove({ revision: first.revision, id: first.servers[0].id })).rejects.toThrow("MCP configuration has an active or interrupted update. See README lock recovery before retrying.");
  expect(await store.list()).toEqual(first);
  expect((await store.definitions())[0].name).toBe("example");
  expect(await readFile(join(root, "servers.lock"), "utf8")).toBe("existing-lock");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
  await rm(join(root, "servers.lock"));
  expect((await store.save(input({ revision: first.revision, name: "second" }))).servers).toHaveLength(2);
  expect(await readdir(root)).toEqual(["servers.json"]);
});

it("rejects a symlink lock without touching its target", async () => {
  const target = join(root, "target");
  await writeFile(target, "unchanged", { mode: 0o644 });
  await symlink(target, join(root, "servers.lock"));
  await expect(createMcpStore(root).save(input())).rejects.toThrow("MCP configuration has an active or interrupted update. See README lock recovery before retrying.");
  expect((await lstat(join(root, "servers.lock"))).isSymbolicLink()).toBe(true);
  expect(await readFile(target, "utf8")).toBe("unchanged");
  expect((await lstat(target)).mode & 0o777).toBe(0o644);
});

it("accepts exactly one cross-process save from the same revision", async () => {
  const worker = join(root, "worker.cjs"), dir = join(root, "data");
  await build({
    stdin: { contents: `
      import { createMcpStore } from ${JSON.stringify(join(import.meta.dirname, "store.ts"))};
      const store = createMcpStore(process.argv[2]);
      process.once("message", async (input) => {
        let result;
        try { const saved = await store.save(input); result = { ok: true, name: saved.servers[0].name }; }
        catch (error) { result = { ok: false, error: error.message }; }
        process.send(result, () => process.disconnect());
      });
      process.send("ready");
    `, resolveDir: import.meta.dirname },
    outfile: worker, bundle: true, platform: "node", format: "cjs", logLevel: "silent",
  });
  const start = () => {
    const child = fork(worker, [dir], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
    let resolveReady: () => void;
    const ready = new Promise<void>((resolve) => { resolveReady = resolve; });
    const finished = new Promise<{ ok: boolean; name?: string; error?: string }>((resolve, reject) => {
      let result: { ok: boolean; name?: string; error?: string };
      child.on("error", reject);
      child.on("message", (message) => { if (message === "ready") resolveReady(); else result = message as typeof result; });
      child.on("exit", (code) => { if (code === 0 && result) resolve(result); else reject(new Error("Store test worker failed.")); });
    });
    return { child, ready, finished };
  };
  const first = start(), second = start();
  try {
    await Promise.all([first.ready, second.ready]);
    first.child.send(input({ name: "first" }));
    second.child.send(input({ name: "second" }));
    const results = await Promise.all([first.finished, second.finished]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)?.error).toMatch(/^MCP configuration (has an active or interrupted update\. See README lock recovery before retrying\.|changed elsewhere\. Reload and try again\.)$/);
    const saved = await createMcpStore(dir).list();
    expect(saved.servers).toHaveLength(1);
    expect(saved.servers[0].name).toBe(results.find((result) => result.ok)?.name);
    expect(await readdir(dir)).toEqual(["servers.json"]);
  } finally {
    first.child.kill();
    second.child.kill();
  }
});

it("rejects duplicate names and unknown identifiers without changing disk", async () => {
  const store = createMcpStore(root), first = await store.save(input());
  const before = await readFile(join(root, "servers.json"));
  await expect(store.save(input({ revision: first.revision }))).rejects.toThrow("unique");
  await expect(store.save(input({ revision: first.revision, id: "00000000-0000-4000-8000-000000000001" }))).rejects.toThrow("no longer exists");
  await expect(store.remove({ revision: first.revision, id: "00000000-0000-4000-8000-000000000001" })).rejects.toThrow("no longer exists");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
});

it.each<Partial<McpSave>>([
  { command: "  " }, { command: "node\0secret" }, { args: ["bad\0arg"] },
  { url: "https://example.com" }, { env: { TOKEN: "dummy\0value" } },
  { providers: [] }, { providers: ["fake", "fake"] }, { providers: [" "] },
  { env: { "BAD-KEY": "dummy" } }, { env: { constructor: "dummy" } },
  { headers: { Authorization: "dummy" } },
  { transport: "http", url: "https://example.com", env: { TOKEN: "dummy" } },
  { transport: "http", url: "https://example.com", command: "node", env: {} },
  { transport: "http", url: "https://example.com", args: ["unused"], env: {} },
  { transport: "http", url: "https://example.com", env: {}, headers: { Authorization: "dummy\0value" } },
  { transport: "http", url: "https://example.com", env: {}, headers: { Authorization: "dummy\rvalue" } },
  { transport: "http", url: "https://example.com", env: {}, headers: { Authorization: "dummy\nvalue" } },
  { transport: "http", url: "http://example.com", env: {} },
  { transport: "http", url: "https://example.com?secret=dummy", env: {} },
  { transport: "http", url: "https://user:dummy@example.com", env: {} },
  { transport: "sse", url: "https://example.com", env: {}, headers: { "Bad Header": "dummy" } },
  { transport: "sse", url: "https://example.com", env: {}, headers: { Authorization: "dummy", authorization: "dummy" } },
])("rejects invalid configuration %# with safe errors", async (overrides) => {
  const store = createMcpStore(root);
  await expect(store.save(input(overrides))).rejects.toThrow("MCP server configuration is invalid.");
  expect(await store.list()).toEqual({ revision: "empty", servers: [] });
});

it("allows a disabled server with no providers", async () => {
  const saved = await createMcpStore(root).save(input({ enabled: false, providers: [] }));
  expect(saved.servers[0].providers).toEqual([]);
});

it.each(["not-json-dummy-secret", '{"version":2,"servers":[]}', '{"version":1,"servers":[],"unknown":"dummy-secret"}'])("does not reset malformed files %#", async (contents) => {
  await writeFile(join(root, "servers.json"), contents);
  const store = createMcpStore(root);
  await expect(store.list()).rejects.toThrow("MCP storage is corrupt.");
  await expect(store.definitions()).rejects.toThrow("MCP storage is corrupt.");
  await expect(store.save(input())).rejects.toThrow("MCP storage is corrupt.");
  expect(await readFile(join(root, "servers.json"), "utf8")).toBe(contents);
});

it("rejects duplicate identifiers in current storage", async () => {
  const store = createMcpStore(root);
  await store.save(input());
  const [server] = await store.definitions();
  const contents = JSON.stringify({ version: 1, servers: [server, { ...server, name: "other" }] });
  await writeFile(join(root, "servers.json"), contents);
  await expect(store.list()).rejects.toThrow("unique");
  expect(await readFile(join(root, "servers.json"), "utf8")).toBe(contents);
});

it("hashes exact on-disk bytes rather than a parsed representation", async () => {
  const bytes = '{ "version": 1, "servers": [] }\n';
  await writeFile(join(root, "servers.json"), bytes);
  expect((await createMcpStore(root).list()).revision).toBe(createHash("sha256").update(bytes).digest("hex"));
});

it("rejects entries larger than 64 KiB without writing", async () => {
  await expect(createMcpStore(root).save(input({ args: Array(20).fill("x".repeat(4096)) }))).rejects.toThrow("size limit");
  expect(await readdir(root)).toEqual([]);
});

it("rejects files larger than 1 MiB without resetting", async () => {
  await writeFile(join(root, "servers.json"), " ".repeat(1024 * 1024 + 1));
  await expect(createMcpStore(root).list()).rejects.toThrow("size limit");
  expect((await lstat(join(root, "servers.json"))).size).toBe(1048577);
});

it("rejects more than 100 entries in current storage", async () => {
  await writeFile(join(root, "servers.json"), JSON.stringify({ version: 1, servers: Array(101).fill({}) }));
  await expect(createMcpStore(root).list()).rejects.toThrow("corrupt");
});

it("rejects the 101st saved server without changing the 100 valid entries", async () => {
  const store = createMcpStore(root);
  await store.save(input());
  const [server] = await store.definitions();
  const servers = Array.from({ length: 100 }, (_, index) => ({ ...server, id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, name: `server_${index}` }));
  await writeFile(join(root, "servers.json"), JSON.stringify({ version: 1, servers }));
  const before = await readFile(join(root, "servers.json")), current = await store.list();
  expect(current.servers).toHaveLength(100);
  await expect(store.save(input({ name: "overflow", revision: current.revision }))).rejects.toThrow("count exceeds");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
});

it("rejects a total serialized file above 1 MiB without changing valid entries", async () => {
  const store = createMcpStore(root);
  await store.save(input({ args: Array(14).fill("x".repeat(4096)) }));
  const [server] = await store.definitions();
  const servers = Array.from({ length: 18 }, (_, index) => ({ ...server, id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, name: `server_${index}` }));
  await writeFile(join(root, "servers.json"), JSON.stringify({ version: 1, servers }));
  const before = await readFile(join(root, "servers.json")), current = await store.list();
  expect(current.servers).toHaveLength(18);
  await expect(store.save(input({ name: "overflow", revision: current.revision, args: Array(14).fill("x".repeat(4096)) }))).rejects.toThrow("storage exceeds the size limit");
  expect(await readFile(join(root, "servers.json"))).toEqual(before);
});

it("rejects file and directory symlinks without touching their targets", async () => {
  const target = join(root, "target"), link = join(root, "linked");
  await mkdir(target);
  await symlink(target, link);
  await expect(createMcpStore(link).save(input())).rejects.toThrow("unsafe");
  expect(await readdir(target)).toEqual([]);
  await writeFile(join(target, "source.json"), "dummy-secret", { mode: 0o644 });
  await symlink(join(target, "source.json"), join(root, "servers.json"));
  await expect(createMcpStore(root).list()).rejects.toThrow("unsafe");
  expect(await readFile(join(target, "source.json"), "utf8")).toBe("dummy-secret");
  expect((await lstat(join(target, "source.json"))).mode & 0o777).toBe(0o644);
});

it("tightens existing private directory and file permissions", async () => {
  await writeFile(join(root, "servers.json"), '{"version":1,"servers":[]}');
  await chmod(root, 0o755);
  await chmod(join(root, "servers.json"), 0o644);
  await createMcpStore(root).list();
  expect((await lstat(root)).mode & 0o777).toBe(0o700);
  expect((await lstat(join(root, "servers.json"))).mode & 0o777).toBe(0o600);
});

it("propagates disk errors without exposing paths and recovers without cached changes", async () => {
  const dir = join(root, "private"), store = createMcpStore(dir), first = await store.save(input());
  const moved = join(root, "moved"), before = await readFile(join(dir, "servers.json"));
  await rename(dir, moved);
  await writeFile(dir, "dummy-blocker");
  await expect(store.save(input({ revision: first.revision, name: "unsaved" }))).rejects.toThrow("MCP storage operation failed.");
  expect(await readFile(join(moved, "servers.json"))).toEqual(before);
  await rm(dir);
  await rename(moved, dir);
  expect(await store.list()).toEqual(first);
  expect((await store.save(input({ revision: first.revision, name: "second" }))).servers).toHaveLength(2);
});

it("removes moved providers and deletes an entry with none left, refusing a stale revision", async () => {
  const store = createMcpStore(join(root, "move"));
  let current = await store.save(input({ name: "one", providers: ["a", "b"] }));
  current = await store.save(input({ revision: current.revision, name: "two", providers: ["a"] }));
  const [one, two] = current.servers;
  await expect(store.removeProviders({ revision: "stale", moved: [{ id: one!.id, providers: ["a"] }] })).rejects.toThrow("changed elsewhere");
  const after = await store.removeProviders({ revision: current.revision, moved: [{ id: one!.id, providers: ["a"] }, { id: two!.id, providers: ["a"] }] });
  expect(after.servers.map((server) => [server.name, server.providers])).toEqual([["one", ["b"]]]);
});
