// Ported from Workspace defaults (seeARMS/paseo-workspace-defaults, MIT, see NOTICE.md): shared/defaults.ts
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const project = z.object({ projectId: z.string().min(1).max(512) });

/** A project's New workspace choice: its checkout mode, and the base branch when it is not the primary one. */
export const workspacePreference = z.object({
  isolation: z.enum(["local", "worktree"]),
  baseRef: z.string().min(1).max(1024).nullable(),
});

export type WorkspacePreference = z.infer<typeof workspacePreference>;

export const getNewWorkspaceDefaults = defineRpc({
  name: "new-workspace-defaults.get",
  input: project,
  output: workspacePreference.extend({ primaryRef: z.string().nullable() }),
});

/** The saved choice of each given project that has one; a project without one uses the defaults and is not listed. */
export const listNewWorkspaceDefaults = defineRpc({
  name: "new-workspace-defaults.list",
  input: z.object({ projectIds: z.array(z.string().min(1).max(512)).max(1000) }),
  output: z.object({ saved: z.array(workspacePreference.extend({ projectId: z.string() })) }),
});

/** Forgets one project's saved choice, so its next New workspace starts from the defaults again. */
export const resetNewWorkspaceDefaults = defineRpc({
  name: "new-workspace-defaults.reset",
  input: project,
  output: z.object({ ok: z.literal(true) }),
});

export const saveNewWorkspaceDefaults = defineRpc({
  name: "new-workspace-defaults.save",
  input: project.extend(workspacePreference.shape),
  output: z.object({ ok: z.literal(true) }),
});
