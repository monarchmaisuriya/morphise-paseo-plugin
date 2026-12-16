import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// The File item in a workspace's + menu: find a file in the workspace to open, or make a new one, then open it in Paseo's own file tab
// (`paseo/file`), which edits, autosaves and handles conflicts. Paseo gives plugins no call to list or create files, so the daemon does
// both, always inside the workspace's own folder.

export const FILE_TAB_PANEL = "file";
export const FILE_LIST_MAX = 50000;

const workspaceId = z.string().min(1).max(200);
// A path inside the workspace, as the user types it: relative, forward or back slashes, no more than 1,024 characters.
export const relativePath = z.string().trim().min(1, "Type a file name").max(1024);

export const listFiles = defineRpc({
  name: "files.workspace.list",
  input: z.object({ workspaceId }),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), files: z.array(z.string()), truncated: z.boolean() }),
    z.object({ ok: z.literal(false), reason: z.string() }),
  ]),
});

export const createFile = defineRpc({
  name: "files.workspace.create",
  input: z.object({ workspaceId, path: relativePath }),
  output: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), path: z.string(), created: z.boolean() }),
    z.object({ ok: z.literal(false), reason: z.string() }),
  ]),
});

/** The best matches for `query` among `files`: name matches first, then path matches, shorter paths first. */
export function matchFiles(files: readonly string[], query: string, limit = 50): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return files.slice(0, limit);
  const parts = q.split(/\s+/);
  const scored: { path: string; score: number }[] = [];
  for (const path of files) {
    const lower = path.toLowerCase();
    if (!parts.every((part) => lower.includes(part))) continue;
    const name = lower.slice(lower.lastIndexOf("/") + 1);
    const score = (name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3) * 10000 + path.length;
    scored.push({ path, score });
  }
  return scored.sort((a, b) => a.score - b.score || a.path.localeCompare(b.path)).slice(0, limit).map((item) => item.path);
}
