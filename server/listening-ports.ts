// The status bar's Ports item on the daemon side: lists the TCP ports agents started, with `lsof`, and stops their process
// on request.
import { execFile } from "node:child_process";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { type ListeningPort, parseCwds, parseLsofListeners, portsList, portsStop, startedUnderDaemon, workspaceFor } from "../shared/listening-ports";

type Run = (command: string, args: string[]) => Promise<string>;
const run: Run = (command, args) => new Promise((resolve, reject) => execFile(command, args, { timeout: 5000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
  // lsof exits 1 when nothing matches; its output is still the answer.
  if (error && !(command === "lsof" && typeof stdout === "string")) reject(error);
  else resolve(String(stdout));
}));

export type PortWorkspace = { directory: string; name: string };
/** This plugin host's parent is the Paseo daemon, which starts every agent. */
export type Own = { pid: number; daemon: number };
const OWN: Own = { pid: process.pid, daemon: process.ppid };

// Paseo's own processes (the app, its daemon, plugin hosts) live in the app bundle.
const PASEO_APP = /\/Paseo\.app\//;

/** Every process: its parent and command line, from `ps -axo pid=,ppid=,command=`. */
export function parseProcessTable(output: string): Map<number, { ppid: number; command: string }> {
  const table = new Map<number, { ppid: number; command: string }>();
  for (const line of output.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (match) table.set(Number(match[1]), { ppid: Number(match[2]), command: match[3]!.trim() });
  }
  return table;
}

/**
 * The ports an agent started: the process runs in a workspace folder (as Orca attributes ports), or it descends from an agent
 * the daemon started. Paseo's own processes never count, and neither do processes below a plugin host or provider server
 * that runs from Paseo's app bundle.
 */
export async function listAgentPorts(workspaces: readonly PortWorkspace[], exec: Run = run, own: Own = OWN): Promise<{ ports: ListeningPort[]; error?: string }> {
  if (process.platform === "win32") return { ports: [], error: "Listing ports is not supported on Windows yet." };
  let output: string, table: Map<number, { ppid: number; command: string }>;
  try {
    output = await exec("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pcn"]);
    table = parseProcessTable(await exec("ps", ["-axo", "pid=,ppid=,command="]));
  } catch (error) { return { ports: [], error: `Could not read listening ports: ${error instanceof Error ? error.message : String(error)}` }; }
  const rows = parseLsofListeners(output).filter((row) => row.pid !== own.pid && row.pid !== own.daemon && !PASEO_APP.test(table.get(row.pid)?.command ?? ""));
  const pids = [...new Set(rows.map((row) => row.pid))];
  const cwds = pids.length ? parseCwds(await exec("lsof", ["-a", "-p", pids.join(","), "-d", "cwd", "-Fn"]).catch(() => "")) : new Map<number, string>();
  const parents = new Map([...table].map(([pid, value]) => [pid, value.ppid]));
  // The daemon's direct child on the way down to `pid`: the agent (or plugin host) the process runs under.
  const topChild = (pid: number) => { let current = pid; for (let steps = 0; steps < 64; steps++) { const parent = parents.get(current); if (parent === undefined || parent <= 1) return undefined; if (parent === own.daemon) return current; current = parent; } return undefined; };
  const ports: ListeningPort[] = [];
  for (const row of rows) {
    const workspace = workspaceFor(cwds.get(row.pid), workspaces);
    const top = topChild(row.pid);
    const underAgent = startedUnderDaemon(row.pid, own.daemon, parents) && top !== undefined && !PASEO_APP.test(table.get(top)?.command ?? "");
    if (!workspace && !underAgent) continue;
    ports.push({ ...row, command: table.get(row.pid)?.command, workspace: workspace?.name });
  }
  return { ports };
}

export async function stopAgentPort(input: { pid: number; port: number }, workspaces: readonly PortWorkspace[], exec: Run = run, kill: (pid: number, signal: NodeJS.Signals) => void = process.kill.bind(process), own: Own = OWN): Promise<{ ok: true } | { ok: false; reason: string }> {
  // A fresh scan decides: the pid may have exited, or another process may hold the port under a reused pid; and only ports
  // agents started can be stopped from here.
  const scan = await listAgentPorts(workspaces, exec, own);
  if (scan.error) return { ok: false, reason: scan.error };
  const row = scan.ports.find((value) => value.pid === input.pid && value.port === input.port);
  if (!row) return { ok: false, reason: `No agent process ${input.pid} is listening on port ${input.port} any more.` };
  try { kill(row.pid, "SIGTERM"); return { ok: true }; }
  catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ESRCH") return { ok: true };
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

type WorkspacePage = { entries: { directory?: string; workspaceDirectory?: string; name?: string; title?: string | null; projectDisplayName?: string; archivingAt?: string | null }[]; pageInfo: { hasMore: boolean; nextCursor?: string | null } };
type WorkspaceLister = { workspaces: { list(options: { page: { limit: number; cursor?: string } }): Promise<WorkspacePage> } };

/** Every open workspace's folder and name, from Paseo. */
export async function workspaceFolders(paseo: WorkspaceLister): Promise<PortWorkspace[]> {
  const folders: (PortWorkspace & { project?: string })[] = [];
  let cursor: string | undefined;
  for (let pages = 0; pages < 50; pages++) {
    const page = await paseo.workspaces.list({ page: { limit: 200, ...(cursor ? { cursor } : {}) } });
    for (const entry of page.entries) {
      const directory = entry.workspaceDirectory ?? entry.directory;
      if (directory && !entry.archivingAt) folders.push({ directory, name: entry.title || entry.name || entry.projectDisplayName || directory, project: entry.projectDisplayName });
    }
    if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) break;
    cursor = page.pageInfo.nextCursor;
  }
  // Several chats can share one folder (a project's local checkout); none of them owns a port there, so the project names it.
  const shared = new Map<string, number>();
  for (const folder of folders) shared.set(folder.directory, (shared.get(folder.directory) ?? 0) + 1);
  const seen = new Set<string>();
  return folders.flatMap(({ project, ...folder }) => {
    if ((shared.get(folder.directory) ?? 0) < 2) return [folder];
    if (seen.has(folder.directory)) return [];
    seen.add(folder.directory);
    return [{ directory: folder.directory, name: project || folder.directory.split("/").pop() || folder.directory }];
  });
}

export function registerListeningPorts(server: PluginServerContext): void {
  const folders = async (paseo: unknown) => workspaceFolders(paseo as WorkspaceLister).catch(() => []);
  server.handle(portsList, async (_input, { paseo }) => listAgentPorts(await folders(paseo)));
  server.handle(portsStop, async (input, { paseo }) => stopAgentPort(input, await folders(paseo)));
}
