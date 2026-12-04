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

export const getCheckoutPreferences = defineRpc({
  name: "checkout-preferences.get",
  input: project,
  output: workspacePreference.extend({ primaryRef: z.string().nullable() }),
});

export const saveCheckoutPreferences = defineRpc({
  name: "checkout-preferences.save",
  input: project.extend(workspacePreference.shape),
  output: z.object({ ok: z.literal(true) }),
});
