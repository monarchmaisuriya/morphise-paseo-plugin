// The status bar's Ports item on the daemon side: lists listening TCP ports with `lsof` and stops their process on request.
import { execFile } from "node:child_process";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { type ListeningPort, parseLsofListeners, parsePsCommands, portsList, portsStop } from "../shared/listening-ports";

type Run = (command: string, args: string[]) => Promise<string>;
const run: Run = (command, args) => new Promise((resolve, reject) => execFile(command, args, { timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout) => {
  // lsof exits 1 when nothing matches; its output is still the answer.
  if (error && !(command === "lsof" && typeof stdout === "string")) reject(error);
  else resolve(String(stdout));
}));

// macOS's own services (AirPlay, Rapport, Control Centre and the like) run from these folders.
const SYSTEM_PATHS = ["/System/", "/usr/libexec/", "/usr/sbin/", "/sbin/"];

/** Why a row must not be stopped from here, or undefined when it may be. */
export function protectedReason(row: { pid: number; command?: string }, own: { pid: number; ppid: number }): string | undefined {
  if (row.pid === own.pid || row.pid === own.ppid) return "This is the Paseo daemon.";
  if (row.pid === 1) return "This is a system process.";
  const command = row.command ?? "";
  if (/\/Paseo\.app\//.test(command)) return "This is part of the Paseo app.";
  if (SYSTEM_PATHS.some((path) => command.startsWith(path))) return "This is a macOS system service.";
  return undefined;
}

export async function listListeningPorts(exec: Run = run, own = { pid: process.pid, ppid: process.ppid }): Promise<{ ports: ListeningPort[]; error?: string }> {
  if (process.platform === "win32") return { ports: [], error: "Listing ports is not supported on Windows yet." };
  let output: string;
  try { output = await exec("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pcn"]); }
  catch (error) { return { ports: [], error: `Could not run lsof: ${error instanceof Error ? error.message : String(error)}` }; }
  const rows = parseLsofListeners(output);
  const pids = [...new Set(rows.map((row) => row.pid))];
  const commands = pids.length ? parsePsCommands(await exec("ps", ["-o", "pid=,command=", "-p", pids.join(",")]).catch(() => "")) : new Map<number, string>();
  return { ports: rows.map((row) => { const command = commands.get(row.pid); return { ...row, command, protectedReason: protectedReason({ pid: row.pid, command }, own) }; }) };
}

export async function stopListeningPort(input: { pid: number; port: number }, exec: Run = run, kill: (pid: number, signal: NodeJS.Signals) => void = process.kill.bind(process), own = { pid: process.pid, ppid: process.ppid }): Promise<{ ok: true } | { ok: false; reason: string }> {
  // A fresh scan decides: the pid may have exited, or a new process may hold the port under a reused pid.
  const scan = await listListeningPorts(exec, own);
  if (scan.error) return { ok: false, reason: scan.error };
  const row = scan.ports.find((value) => value.pid === input.pid && value.port === input.port);
  if (!row) return { ok: false, reason: `Nothing with process ${input.pid} is listening on port ${input.port} any more.` };
  if (row.protectedReason) return { ok: false, reason: row.protectedReason };
  try { kill(row.pid, "SIGTERM"); return { ok: true }; }
  catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ESRCH") return { ok: true };
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

export function registerListeningPorts(server: PluginServerContext): void {
  server.handle(portsList, () => listListeningPorts());
  server.handle(portsStop, (input) => stopListeningPort(input));
}
