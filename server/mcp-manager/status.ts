import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServerStatus } from "../../shared/mcp-config";

// Live status comes from each provider's own CLI, the only party that connects to the servers:
// - Claude `claude mcp list`: "✔ Connected", "! Needs authentication", "✘ Failed to connect"
//   (https://code.claude.com/docs/en/mcp).
// - OpenCode `opencode mcp list`: "✓ name  connected", "⚠ name  needs authentication"
//   (https://opencode.ai/docs/mcp-servers); "failed" and "disabled" from the same list.
// - Codex `codex app-server`, request `mcpServerStatus/list` (schema from
//   `codex app-server generate-json-schema`): a returned tool catalog means it connected, `toolsError` that
//   discovery failed, `authStatus: notLoggedIn` that it needs sign-in.
// Other providers have no status command, so their servers carry no status.
export type StatusMap = Map<string, McpServerStatus>;
type Run = (file: string, args: string[], cwd: string) => Promise<string>;
type Request = (cwd: string) => Promise<unknown>;

const run: Run = (file, args, cwd) => new Promise((resolve, reject) => {
  execFile(file, args, { cwd, timeout: 45_000, maxBuffer: 1024 * 1024, env: { ...process.env, NO_COLOR: "1" } }, (error, stdout) => error ? reject(error) : resolve(stdout));
});

// One JSON-RPC exchange with `codex app-server` over stdio: initialize, then mcpServerStatus/list.
const codexServers: Request = (cwd) => new Promise((resolve, reject) => {
  const child = spawn("codex", ["app-server"], { cwd, stdio: ["pipe", "pipe", "ignore"] });
  let buffer = "", settled = false;
  const finish = (error: Error | null, value?: unknown) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    child.kill();
    if (error) reject(error); else resolve(value);
  };
  const timer = setTimeout(() => finish(new Error("Codex status timed out")), 45_000);
  const send = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
  child.on("error", (error) => finish(error));
  child.on("exit", () => finish(new Error("Codex app server exited")));
  child.stdout.on("data", (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    if (buffer.length > 4 * 1024 * 1024) return finish(new Error("Codex status output too large"));
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      let message: { id?: unknown; result?: unknown; error?: unknown };
      try { message = JSON.parse(line); } catch { continue; }
      if (message.id === 1) { send({ method: "initialized" }); send({ id: 2, method: "mcpServerStatus/list", params: { detail: "full" } }); }
      else if (message.id === 2) finish(message.error ? new Error("Codex status failed") : null, message.result);
    }
  });
  send({ id: 1, method: "initialize", params: { clientInfo: { name: "morphise", version: "1" } } });
});

export function parseClaudeStatus(output: string): StatusMap {
  const statuses: StatusMap = new Map();
  for (const line of output.split("\n")) {
    const name = /^([^:]+): /.exec(line)?.[1];
    if (!name) continue;
    if (line.endsWith("✔ Connected")) statuses.set(name, "connected");
    else if (/ - ! Needs authentication$/.test(line)) statuses.set(name, "needs-auth");
    else if (/ - ✘ /.test(line)) statuses.set(name, "failed");
    else if (/ - ⊘ /.test(line)) statuses.set(name, "disabled");
  }
  return statuses;
}

export function parseCodexStatus(result: unknown): StatusMap {
  const statuses: StatusMap = new Map();
  const data = (result as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return statuses;
  for (const item of data as { name?: unknown; authStatus?: unknown; runtimeStatus?: unknown; tools?: unknown; toolsError?: unknown }[]) {
    if (typeof item.name !== "string") continue;
    if (item.runtimeStatus === "disabled") statuses.set(item.name, "disabled");
    else if (item.authStatus === "notLoggedIn" || item.runtimeStatus === "authenticationRequired") statuses.set(item.name, "needs-auth");
    else if (typeof item.toolsError === "string" || item.runtimeStatus === "failed") statuses.set(item.name, "failed");
    else if (item.runtimeStatus === "connected" || (item.tools !== null && typeof item.tools === "object")) statuses.set(item.name, "connected");
  }
  return statuses;
}

export function parseOpencodeStatus(output: string): StatusMap {
  const statuses: StatusMap = new Map();
  for (const line of output.split("\n")) {
    const match = /^\S+\s+(\S+)\s{2,}(connected|needs authentication|needs client registration|failed|disabled)\b/.exec(line.trim());
    if (!match) continue;
    const [, name, state] = match;
    statuses.set(name!, state === "connected" ? "connected" : state === "failed" ? "failed" : state === "disabled" ? "disabled" : "needs-auth");
  }
  return statuses;
}

/** Reads live status per provider family. A missing CLI, a timeout or unexpected output yields no status, never a guess. */
export function createStatusReader(options: { run?: Run; codex?: Request; home?: string; ttlMs?: number } = {}) {
  const exec = options.run ?? run, codex = options.codex ?? codexServers, ttl = options.ttlMs ?? 60_000;
  const cache = new Map<string, { at: number; value: Promise<StatusMap> }>();
  async function read(family: string): Promise<StatusMap> {
    // OpenCode loads its global configuration reliably only when started under the home folder, so it runs there.
    // The others run in an empty folder of their own so no project configuration is mixed in. Claude does not
    // start local servers outside a trusted folder; those report no status.
    if (family.startsWith("opencode")) {
      try { return parseOpencodeStatus(await exec("opencode", ["mcp", "list"], options.home ?? homedir())); } catch { return new Map(); }
    }
    const cwd = await mkdtemp(join(tmpdir(), "morphise-mcp-status-"));
    try {
      if (family === "claude") return parseClaudeStatus(await exec("claude", ["mcp", "list"], cwd));
      if (family === "codex") return parseCodexStatus(await codex(cwd));
      return new Map();
    } catch { return new Map(); }
    finally { await rm(cwd, { recursive: true, force: true }); }
  }
  return {
    forget(family: string) { cache.delete(family); },
    get(family: string, refresh = false): Promise<StatusMap> {
      const hit = cache.get(family);
      if (hit && !refresh && Date.now() - hit.at < ttl) return hit.value;
      const value = read(family);
      cache.set(family, { at: Date.now(), value });
      return value;
    },
  };
}
