import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// TCP ports something on the daemon's computer is listening on, for the status bar's Ports item. Modelled on Orca's port
// scanner (src/main/ports in stablyai/orca): `lsof -nP -iTCP -sTCP:LISTEN`, one row per port and process, and Stop sends
// SIGTERM only after a fresh scan shows the same process still holds that port.
export const listeningPortSchema = z.object({
  port: z.number().int().positive(),
  /** Addresses the process listens on for this port: `*` (every interface), `127.0.0.1`, `[::1]` and so on. */
  hosts: z.array(z.string()),
  pid: z.number().int().positive(),
  name: z.string(),
  command: z.string().optional(),
  /** Why Stop is refused for this row (Paseo itself), or absent when it can be stopped. */
  protectedReason: z.string().optional(),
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
export function parseLsofListeners(output: string): Omit<ListeningPort, "command" | "protectedReason">[] {
  const rows = new Map<string, Omit<ListeningPort, "command" | "protectedReason">>();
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

/** `ps -o pid=,command=` lines as a pid to command line map. */
export function parsePsCommands(output: string): Map<number, string> {
  const commands = new Map<number, string>();
  for (const line of output.split("\n")) {
    const match = /^\s*(\d+)\s+(.+)$/.exec(line);
    if (match) commands.set(Number(match[1]), match[2]!.trim());
  }
  return commands;
}

/** The address to show for a row: localhost when it listens on every interface or on loopback only. */
export function portAddress(port: Pick<ListeningPort, "port" | "hosts">): string {
  const host = port.hosts.find((value) => value !== "*" && value !== "127.0.0.1" && value !== "[::1]" && value !== "[::]");
  return `${host ?? "localhost"}:${port.port}`;
}
