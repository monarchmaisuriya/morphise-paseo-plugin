import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// TCP ports agents started on the daemon's computer, for the status bar's Ports item. Modelled on Orca's port scanner
// (src/main/ports in stablyai/orca): `lsof -nP -iTCP -sTCP:LISTEN`, one row per port and process, owned by a workspace when
// the process runs inside it, and Stop sends SIGTERM only after a fresh scan shows the same process still holds that port.
export const listeningPortSchema = z.object({
  port: z.number().int().positive(),
  /** Addresses the process listens on for this port: `*` (every interface), `127.0.0.1`, `[::1]` and so on. */
  hosts: z.array(z.string()),
  pid: z.number().int().positive(),
  name: z.string(),
  command: z.string().optional(),
  /** The workspace the process runs in, when its working folder is inside one. */
  workspace: z.string().optional(),
});
export type ListeningPort = z.infer<typeof listeningPortSchema>;

export const portsList = defineRpc({
  name: "morphise.ports.list",
  input: z.object({}),
  output: z.object({ ports: z.array(listeningPortSchema), error: z.string().optional() }),
});

export const portsStop = defineRpc({
  name: "morphise.ports.stop",
  input: z.object({ pid: z.number().int().positive(), port: z.number().int().positive() }),
  output: z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), reason: z.string() })]),
});

/** Rows from `lsof -nP -iTCP -sTCP:LISTEN -F pcn`: one per port and process, addresses merged, sorted by port. */
type ListenerRow = Omit<ListeningPort, "command" | "workspace">;
export function parseLsofListeners(output: string): ListenerRow[] {
  const rows = new Map<string, ListenerRow>();
  let pid = 0, name = "";
  for (const line of output.split("\n")) {
    const kind = line[0], value = line.slice(1);
    if (kind === "p") { pid = Number.parseInt(value, 10) || 0; name = ""; }
    else if (kind === "c") name = value;
    else if (kind === "n" && pid > 0) {
      const at = value.lastIndexOf(":");
      const port = Number.parseInt(value.slice(at + 1), 10);
      if (at < 0 || !Number.isSafeInteger(port) || port <= 0) continue;
      const host = value.slice(0, at) || "*";
      const key = `${port}:${pid}`;
      const row = rows.get(key) ?? { port, hosts: [], pid, name };
      if (!row.hosts.includes(host)) row.hosts.push(host);
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.port - b.port || a.pid - b.pid);
}

/** The address to show for a row: localhost when it listens on every interface or on loopback only. */
export function portAddress(port: Pick<ListeningPort, "port" | "hosts">): string {
  const host = port.hosts.find((value) => value !== "*" && value !== "127.0.0.1" && value !== "[::1]" && value !== "[::]");
  return `${host ?? "localhost"}:${port.port}`;
}

/** `lsof -a -p <pids> -d cwd -Fn` output as a pid to working folder map. */
export function parseCwds(output: string): Map<number, string> {
  const cwds = new Map<number, string>();
  let pid = 0;
  for (const line of output.split("\n")) {
    if (line[0] === "p") pid = Number.parseInt(line.slice(1), 10) || 0;
    else if (line[0] === "n" && pid > 0) cwds.set(pid, line.slice(1));
  }
  return cwds;
}

/**
 * Whether the process runs under an agent: the daemon starts agents (and plugin hosts and provider servers) as its own
 * children, and an agent's shells and servers sit below them, so a process two or more levels under the daemon is one an
 * agent or a workspace terminal started.
 */
export function startedUnderDaemon(pid: number, daemon: number, parents: ReadonlyMap<number, number>): boolean {
  let depth = 0;
  for (let current = pid, steps = 0; current > 1 && steps < 64; steps++) {
    const parent = parents.get(current);
    if (parent === undefined) return false;
    depth++;
    if (parent === daemon) return depth >= 2;
    current = parent;
  }
  return false;
}

/** The deepest workspace folder holding `cwd`, so a worktree wins over the project folder it sits in. */
export function workspaceFor<W extends { directory: string }>(cwd: string | undefined, workspaces: readonly W[]): W | undefined {
  if (!cwd) return undefined;
  let best: W | undefined;
  for (const workspace of workspaces) {
    const dir = workspace.directory.replace(/\/+$/, "");
    if (dir && (cwd === dir || cwd.startsWith(`${dir}/`)) && (!best || dir.length > best.directory.replace(/\/+$/, "").length)) best = workspace;
  }
  return best;
}
