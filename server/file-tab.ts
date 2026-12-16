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

/** The workspace's files, relative and with forward slashes: what git tracks and does not ignore, else a walk that skips build folders. */
export async function workspaceFiles(root: string, max = FILE_LIST_MAX): Promise<{ files: string[]; truncated: boolean }> {
  try {
    const { stdout } = await run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, maxBuffer: 64 * 1024 * 1024, timeout: 10_000 });
    const files = stdout.split("\0").filter(Boolean);
    return { files: files.slice(0, max), truncated: files.length > max };
  } catch {
    const files: string[] = [];
    const walk = async (dir: string): Promise<boolean> => {
      for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if (files.length >= max) return true;
        if (entry.isDirectory()) { if (!SKIP.has(entry.name) && await walk(join(dir, entry.name))) return true; }
        else if (entry.isFile()) files.push(relative(root, join(dir, entry.name)).split(sep).join("/"));
      }
      return false;
    };
    const truncated = await walk(root);
    return { files: files.sort(), truncated };
  }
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
