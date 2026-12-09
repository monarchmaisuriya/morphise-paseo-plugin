import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServerStatus } from "../../shared/mcp-config";

// Live status comes from the provider's own CLI, which is the only party that connects to the servers:
// Claude `claude mcp list` (https://code.claude.com/docs/en/mcp: "✔ Connected", "! Needs authentication",
// "✘ Failed to connect") and Codex `codex mcp list --json` (`auth_status`: unsupported, not_logged_in,
// bearer_token, o_auth; https://docs.rs/codex-protocol/latest/codex_protocol/protocol/enum.McpAuthStatus.html).
// Other providers have no status command, so their servers carry no status.
export type StatusMap = Map<string, McpServerStatus>;
type Run = (file: string, args: string[], cwd: string) => Promise<string>;

const run: Run = (file, args, cwd) => new Promise((resolve, reject) => {
  execFile(file, args, { cwd, timeout: 45_000, maxBuffer: 1024 * 1024, env: { ...process.env, NO_COLOR: "1" } }, (error, stdout) => error ? reject(error) : resolve(stdout));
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

export function parseCodexStatus(output: string): StatusMap {
  const statuses: StatusMap = new Map();
  const value: unknown = JSON.parse(output);
  if (!Array.isArray(value)) return statuses;
  for (const item of value as { name?: unknown; enabled?: unknown; auth_status?: unknown }[]) {
    if (typeof item.name !== "string") continue;
    // Codex reports sign-in state only; it does not test the connection.
    if (item.enabled === false) statuses.set(item.name, "disabled");
    else if (item.auth_status === "not_logged_in") statuses.set(item.name, "needs-auth");
  }
  return statuses;
}

/** Reads live status per provider family. A missing CLI, a timeout or unexpected output yields no status, never a guess. */
export function createStatusReader(options: { run?: Run; ttlMs?: number } = {}) {
  const exec = options.run ?? run, ttl = options.ttlMs ?? 60_000;
  const cache = new Map<string, { at: number; value: Promise<StatusMap> }>();
  async function read(family: string): Promise<StatusMap> {
    // Claude skips stdio servers in folders it has not been told to trust, so it runs in an empty
    // folder of its own; it still cannot start those, and they report no status.
    const cwd = await mkdtemp(join(tmpdir(), "morphise-mcp-status-"));
    try {
      if (family === "claude") return parseClaudeStatus(await exec("claude", ["mcp", "list"], cwd));
      if (family === "codex") return parseCodexStatus(await exec("codex", ["mcp", "list", "--json"], cwd));
      return new Map();
    } catch { return new Map(); }
    finally { await rm(cwd, { recursive: true, force: true }); }
  }
  return {
    get(family: string, refresh = false): Promise<StatusMap> {
      const hit = cache.get(family);
      if (hit && !refresh && Date.now() - hit.at < ttl) return hit.value;
      const value = read(family);
      cache.set(family, { at: Date.now(), value });
      return value;
    },
  };
}
