/// <reference types="node" />
import { mkdir, open, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createFile, lookUpPath } from "../shared/file-tab";

// The daemon side of the File item (shared/file-tab.ts): where a typed path points, and a new empty file there. Any file on this computer
// may be opened or created; an existing file is never written.

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The absolute path `typed` names: as written when absolute, under the home folder for `~` or `~/…`, otherwise inside `base`. */
export function absolutePath(typed: string, base: string | null, home = homedir()): string | null {
  const path = typed.trim();
  if (path === "~") return home;
  if (path.startsWith("~/") || path.startsWith("~\\")) return resolve(home, path.slice(2));
  if (isAbsolute(path)) return resolve(path);
  return base ? resolve(base, path) : null;
}

export async function kindOf(path: string): Promise<"file" | "folder" | "missing"> {
  const found = await stat(path).catch(() => null);
  return !found ? "missing" : found.isDirectory() ? "folder" : "file";
}

/** Makes an empty file at `path` (and its missing folders); an existing file is left as it is. */
export async function createFileAt(path: string): Promise<{ ok: true; path: string; created: boolean } | { ok: false; reason: string }> {
  if (/[/\\]$/.test(path)) return { ok: false, reason: "Add a file name after the folder." };
  try {
    const kind = await kindOf(path);
    if (kind === "folder") return { ok: false, reason: `${path} is a folder, not a file.` };
    if (kind === "file") return { ok: true, path, created: false };
    await mkdir(dirname(path), { recursive: true });
    const handle = await open(path, "wx", 0o644);
    await handle.close();
    return { ok: true, path, created: true };
  } catch (error) {
    return { ok: false, reason: `Could not create ${path}: ${reasonOf(error)}` };
  }
}

interface WorkspaceReader { workspaces: { ref(id: string): { refresh(): Promise<{ workspaceDirectory?: string | null } | null> } } }

async function folderOf(paseo: WorkspaceReader, workspaceId: string) {
  const folder = (await paseo.workspaces.ref(workspaceId).refresh().catch(() => null))?.workspaceDirectory;
  return folder && (await kindOf(folder)) === "folder" ? folder : null;
}

const NO_BASE = "Type a full path, such as ~/notes.md: this workspace has no folder on this computer to start a relative path from.";

export function registerFileTab(server: PluginServerContext) {
  server.handle(lookUpPath, async ({ workspaceId, path }, { paseo }) => {
    const absolute = absolutePath(path, await folderOf(paseo as unknown as WorkspaceReader, workspaceId));
    return absolute ? { ok: true as const, path: absolute, kind: await kindOf(absolute) } : { ok: false as const, reason: NO_BASE };
  });
  server.handle(createFile, async ({ workspaceId, path }, { paseo }) => {
    const trailing = /[/\\]$/.test(path.trim());
    const absolute = absolutePath(path, await folderOf(paseo as unknown as WorkspaceReader, workspaceId));
    if (!absolute) return { ok: false as const, reason: NO_BASE };
    return createFileAt(trailing ? `${absolute}/` : absolute);
  });
}
