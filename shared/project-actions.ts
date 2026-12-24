import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// Remove project in "Your groups". The plugin SDK has no call for it, so the daemon side runs Paseo's CLI
// (`paseo project delete`), which deletes the project and its workspaces; worktrees Paseo made go with them.

// Paseo's project ids (prj_<hex>); one word the CLI cannot read as an option.
const PROJECT_ID = /^[A-Za-z0-9_-]{1,100}$/;

export function checkProjectId(id: string): string | null {
  return PROJECT_ID.test(id) ? null : "Not a project id";
}

// Since Paseo 0.22.0 the delete stops, changing nothing more, when archiving a workspace would lose work (uncommitted
// changes, a running agent, a plugin's warning). `blocked` then lists why, and Remove anyway sends `force`.
const removeResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), removedWorkspaceIds: z.array(z.string()) }),
  z.object({ ok: z.literal(false), error: z.string(), blocked: z.literal(true).optional(), reasons: z.array(z.string()).optional(), removedWorkspaceIds: z.array(z.string()).optional() }),
]);
export type RemoveProjectResult = z.output<typeof removeResult>;

export const removeProject = defineRpc({ name: "morphise.project.remove", input: z.object({ projectId: z.string().max(200), force: z.boolean().optional() }), output: removeResult });

// Rename and Change folder in a project's menu, through the CLI as Remove is. Paseo has no way to change a project's folder,
// so Change folder registers the new folder as a project and copies Morphise's settings to it; the old one stays until removed.
const failed = z.object({ ok: z.literal(false), error: z.string() });
export const renameProject = defineRpc({ name: "morphise.project.rename", input: z.object({ projectId: z.string().max(200), name: z.string().max(200).nullable() }), output: z.discriminatedUnion("ok", [z.object({ ok: z.literal(true) }), failed]) });
// `existed`: the folder was already a project, so its own name and New workspace defaults were kept. `warnings`: copies that failed.
const relocated = z.object({ ok: z.literal(true), projectId: z.string(), path: z.string(), existed: z.boolean(), warnings: z.array(z.string()) });
export type RelocateProjectResult = z.output<typeof relocated> | z.output<typeof failed>;
export const relocateProject = defineRpc({ name: "morphise.project.relocate", input: z.object({ projectId: z.string().max(200), path: z.string().min(1).max(4096) }), output: z.discriminatedUnion("ok", [relocated, failed]) });
// The projects on this daemon whose folder is not there any more.
export const missingProjectFolders = defineRpc({ name: "morphise.project.folders", input: z.object({}), output: z.object({ missing: z.array(z.string()) }) });
