/// <reference types="node" />
import { execFile } from "node:child_process";
import { mkdir, open, readdir, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createFile, FILE_LIST_MAX, listFiles } from "../shared/file-tab";

// The daemon side of the File item (shared/file-tab.ts): the workspace's files, and a new empty file. Every path is resolved inside the
// workspace's own folder; one that leaves it (.., an absolute path, a link pointing outside) is refused. Existing files are never written.

const run = promisify(execFile);
const SKIP = new Set([".git", "node_modules", ".next", "dist", "build", ".turbo", ".cache", "coverage", ".venv", "__pycache__", "target"]);
const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Where `path` lands inside `root`, or null when it would leave it. Both may use either slash. */
export function insideRoot(root: string, path: string): string | null {
  const cleaned = path.replace(/\\/g, "/").trim();
  if (!cleaned || isAbsolute(cleaned) || /^[A-Za-z]:/.test(cleaned)) return null;
  const target = resolve(root, cleaned);
  const rel = relative(root, target);
  return rel && !rel.startsWith("..") && !isAbsolute(rel) ? target : null;
}

/** A git repository's files, relative to it with forward slashes: tracked plus untracked ones it doesn't ignore. A repository nested inside it
 * comes back as one entry ending in "/"; null when `dir` is not a repository. */
async function gitFiles(dir: string): Promise<string[] | null> {
  try {
    const { stdout } = await run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: dir, maxBuffer: 64 * 1024 * 1024, timeout: 10_000 });
    return stdout.split("\0").filter(Boolean);
  } catch { return null; }
}
const isRepo = async (dir: string) => !!(await stat(join(dir, ".git")).catch(() => null));

/**
 * The workspace's files, relative and with forward slashes. A repository lists what git tracks plus untracked files it doesn't ignore,
 * and each repository inside it (a folder holding several) lists its own the same way; a plain folder is walked, skipping build folders,
 * and any repository the walk reaches is listed by git. At most `max` files.
 */
export async function workspaceFiles(root: string, max = FILE_LIST_MAX): Promise<{ files: string[]; truncated: boolean }> {
  const files: string[] = [];
  let truncated = false;
  const add = (path: string) => { if (files.length >= max) { truncated = true; return false; } files.push(path); return true; };
  const fromRepo = async (dir: string, prefix: string, depth: number): Promise<boolean> => {
    const listed = await gitFiles(dir);
    if (listed === null) return walk(dir, prefix, depth);
    // A repository placed inside this one and kept out of it (Morphise's independent projects put each member in .git/info/exclude)
    // is still the workspace's: its own files are listed too.
    const named = new Set(listed.map((entry) => entry.split("/")[0]));
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if ((entry.isDirectory() || entry.isSymbolicLink()) && entry.name !== ".git" && !named.has(entry.name) && !SKIP.has(entry.name) && await isRepo(join(dir, entry.name))) listed.push(`${entry.name}/`);
    }
    for (const entry of listed) {
      if (entry.endsWith("/")) { if (depth < 4 && !(await fromRepo(join(dir, entry), prefix + entry, depth + 1))) return false; }
      else if (!add(prefix + entry)) return false;
    }
    return true;
  };
  const walk = async (dir: string, prefix: string, depth: number): Promise<boolean> => {
    const entries = (await readdir(dir, { withFileTypes: true }).catch(() => [])).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP.has(entry.name)) continue;
        const ok = await isRepo(path) ? await fromRepo(path, `${prefix}${entry.name}/`, depth + 1) : await walk(path, `${prefix}${entry.name}/`, depth);
        if (!ok) return false;
      } else if (entry.isFile() && !add(prefix + entry.name)) return false;
    }
    return true;
  };
  await (await isRepo(root) ? fromRepo(root, "", 0) : walk(root, "", 0));
  return { files, truncated };
}

/** Makes an empty file at `path` inside `root` (and its missing folders); an existing file is left as it is. */
export async function createWorkspaceFile(root: string, path: string): Promise<{ ok: true; path: string; created: boolean } | { ok: false; reason: string }> {
  const target = insideRoot(root, path);
  if (!target) return { ok: false, reason: "Choose a path inside the workspace, such as src/notes.md." };
  if (/[/\\]$/.test(path.trim())) return { ok: false, reason: "Add a file name after the folder." };
  const rel = relative(root, target).split(sep).join("/");
  try {
    await mkdir(dirname(target), { recursive: true });
    // A folder reached through a link must still be inside the workspace.
    const [realRoot, realParent] = await Promise.all([realpath(root), realpath(dirname(target))]);
    const fromRoot = relative(realRoot, realParent);
    if (fromRoot.startsWith("..") || isAbsolute(fromRoot)) return { ok: false, reason: "That folder links outside the workspace." };
    const existing = await stat(target).catch(() => null);
    if (existing) return existing.isFile() ? { ok: true, path: rel, created: false } : { ok: false, reason: `${rel} is a folder, not a file.` };
    const handle = await open(target, "wx", 0o644);
    await handle.close();
    return { ok: true, path: rel, created: true };
  } catch (error) {
    return { ok: false, reason: `Could not create ${rel}: ${reasonOf(error)}` };
  }
}

interface WorkspaceReader { workspaces: { ref(id: string): { refresh(): Promise<{ workspaceDirectory?: string | null; archivingAt?: string | null } | null> } } }

async function folderOf(paseo: WorkspaceReader, workspaceId: string) {
  const workspace = await paseo.workspaces.ref(workspaceId).refresh();
  const folder = workspace?.workspaceDirectory;
  if (!workspace || workspace.archivingAt || !folder) return null;
  return (await stat(folder).catch(() => null))?.isDirectory() ? folder : null;
}

export function registerFileTab(server: PluginServerContext) {
  server.handle(listFiles, async ({ workspaceId }, { paseo }) => {
    const folder = await folderOf(paseo as unknown as WorkspaceReader, workspaceId);
    if (!folder) return { ok: false as const, reason: "This workspace has no folder on this computer." };
    return { ok: true as const, ...(await workspaceFiles(folder)) };
  });
  server.handle(createFile, async ({ workspaceId, path }, { paseo }) => {
    const folder = await folderOf(paseo as unknown as WorkspaceReader, workspaceId);
    if (!folder) return { ok: false as const, reason: "This workspace has no folder on this computer." };
    return createWorkspaceFile(folder, path);
  });
}
