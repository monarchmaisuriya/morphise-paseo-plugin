import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// The File item in a workspace's + menu: type the path of any file on the daemon's computer (absolute, `~/…`, or relative to the
// workspace's folder) to open it, or a path that does not exist yet to create it; either way it opens in Paseo's own file tab
// (`paseo/file`), which edits, autosaves and handles conflicts. Paseo gives plugins no call to look up or create a file, so the daemon does.

export const FILE_TAB_PANEL = "file";

const workspaceId = z.string().min(1).max(200);
// A path as the user types it: absolute, starting with ~, or relative to the workspace's folder; either slash; at most 4,096 characters.
export const typedPath = z.string().trim().min(1, "Type a file path").max(4096);

const failure = z.object({ ok: z.literal(false), reason: z.string() });

export const lookUpPath = defineRpc({
  name: "files.path.look-up",
  input: z.object({ workspaceId, path: typedPath }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), path: z.string(), kind: z.enum(["file", "folder", "missing"]) }), failure]),
});

export const createFile = defineRpc({
  name: "files.path.create",
  input: z.object({ workspaceId, path: typedPath }),
  output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), path: z.string(), created: z.boolean() }), failure]),
});
