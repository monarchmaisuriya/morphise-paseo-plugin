import { existsSync, statSync } from "node:fs";
import { mkdir, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { checkFolderName, cloneProject, createFolderProject, isRepoReference, type OpenedProject, openFolderProject, suggestFolders } from "../shared/add-project";
import { type CliRunner, findCli, isExecutable, spawnCli } from "./agent-actions";

// The daemon side of Morphise's Add project dialog. Each tab does what Paseo's own does, through Paseo's CLI (argument lists,
// never a shell): Existing registers a folder, Clone clones a GitHub repository and registers it, New folder creates and registers
// one. Paths are on the daemon's machine, as in Paseo's dialog.

const CLI_MS = 25_000;
const SUGGESTIONS = 40;
const withHome = (args: string[], home: string | undefined) => (home ? [...args, "--home", home] : args);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** "~/x" and relative paths from the home folder, as Paseo's path field reads them. */
export function expandPath(path: string, home = homedir()): string {
  const text = path.trim();
  if (text === "~") return home;
  if (text.startsWith("~/")) return join(home, text.slice(2));
  return isAbsolute(text) ? resolve(text) : resolve(home, text);
}

const isDirectory = (path: string) => { try { return statSync(path).isDirectory(); } catch { return false; } };

export function createAddProject({ run, cli, home }: { run: CliRunner; cli: () => string | null; home: string | undefined }) {
  async function paseo(args: string[]): Promise<{ ok: true; json: Record<string, unknown> } | { ok: false; error: string }> {
    const path = cli();
    if (!path) return { ok: false, error: "The paseo command was not found on the daemon's machine" };
    const outcome = await run(path, withHome([...args, "--json"], home), CLI_MS);
    if (outcome.timedOut) return { ok: false, error: "Paseo took too long" };
    let json: Record<string, unknown> = {};
    try { json = JSON.parse(outcome.stdout) as Record<string, unknown>; } catch { /* reported below */ }
    const failure = (json.error as { message?: unknown } | undefined)?.message;
    if (outcome.code !== 0 || typeof failure === "string") return { ok: false, error: typeof failure === "string" ? failure : outcome.stderr.trim() || outcome.stdout.trim() || `paseo exited with code ${outcome.code}` };
    return { ok: true, json };
  }

  async function register(path: string): Promise<OpenedProject> {
    const created = await paseo(["project", "create", path]);
    if (!created.ok) return created;
    const projectId = created.json.projectId;
    return typeof projectId === "string" ? { ok: true, projectId, path: String(created.json.path ?? path) } : { ok: false, error: "Paseo did not return the project" };
  }

  async function open({ path }: { path: string }): Promise<OpenedProject> {
    const folder = expandPath(path);
    if (!isDirectory(folder)) return { ok: false, error: "Directory not found." };
    return register(folder);
  }

  async function clone({ repo, location }: { repo: string; location: string }): Promise<OpenedProject> {
    if (!isRepoReference(repo)) return { ok: false, error: "Enter owner/repo or a Git URL" };
    const parent = expandPath(location || "~");
    if (!isDirectory(parent)) return { ok: false, error: "The location does not exist" };
    const shorthand = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.trim());
    const cloned = await paseo(["clone", repo.trim(), "--dir", parent, ...(shorthand ? ["--protocol", "https"] : [])]);
    if (!cloned.ok) return cloned;
    const projectId = cloned.json.projectId, path = cloned.json.checkoutPath;
    return typeof projectId === "string" && typeof path === "string" ? { ok: true, projectId, path } : { ok: false, error: "Paseo did not return the project" };
  }

  async function newFolder({ name, location }: { name: string; location: string }): Promise<OpenedProject> {
    const problem = checkFolderName(name);
    if (problem) return { ok: false, error: problem };
    const parent = expandPath(location || "~");
    if (!isDirectory(parent)) return { ok: false, error: "The location does not exist" };
    const folder = join(parent, name.trim());
    if (existsSync(folder)) return { ok: false, error: `${name.trim()} already exists there` };
    try { await mkdir(folder); } catch (error) { return { ok: false, error: message(error) }; }
    return register(folder);
  }

  /** Paseo's projects, then Git repositories beside them and in the home folder, filtered by the text typed. */
  async function suggest({ query }: { query: string }, projects: readonly { projectRootPath: string; projectDisplayName?: string }[]) {
    const homeDir = homedir();
    const text = query.trim();
    // A typed path lists that folder's subfolders.
    if (text.startsWith("/") || text.startsWith("~")) {
      const typed = expandPath(text, homeDir);
      const [folder, prefix] = isDirectory(typed) && /[/]$/.test(text) ? [typed, ""] : [dirname(typed), basename(typed).toLowerCase()];
      const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
      const folders = [...(isDirectory(typed) ? [{ path: typed, name: basename(typed) || typed }] : []), ...entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name.toLowerCase().startsWith(prefix)).map((entry) => ({ path: join(folder, entry.name), name: entry.name }))];
      return { home: homeDir, folders: dedupe(folders).slice(0, SUGGESTIONS) };
    }
    const known = projects.map((project) => ({ path: project.projectRootPath, name: project.projectDisplayName || basename(project.projectRootPath) }));
    const parents = [...new Set([homeDir, ...known.map((item) => dirname(item.path))])].filter((path) => path.startsWith(homeDir));
    const nearby = (await Promise.all(parents.slice(0, 12).map(async (parent) => {
      const entries = await readdir(parent, { withFileTypes: true }).catch(() => []);
      return entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && existsSync(join(parent, entry.name, ".git"))).map((entry) => ({ path: join(parent, entry.name), name: entry.name }));
    }))).flat();
    const needle = text.toLowerCase();
    const folders = dedupe([...known, ...nearby]).filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.path.toLowerCase().includes(needle));
    return { home: homeDir, folders: folders.slice(0, SUGGESTIONS) };
  }

  return { open, clone, newFolder, suggest };
}

function dedupe<T extends { path: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => (seen.has(item.path) ? false : (seen.add(item.path), true)));
}

export function registerAddProject(server: PluginServerContext) {
  const actions = createAddProject({ run: spawnCli, cli: () => findCli(process.env, isExecutable), home: process.env.PASEO_HOME || undefined });
  server.handle(openFolderProject, (input) => actions.open(input));
  server.handle(cloneProject, (input) => actions.clone(input));
  server.handle(createFolderProject, (input) => actions.newFolder(input));
  server.handle(suggestFolders, async (input, { paseo }) => actions.suggest(input, (await paseo.projects.list()).projects));
}
