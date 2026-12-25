// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): shared/git.ts
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Branches of a project checkout on the daemon machine, newest commit first. */
export const branchesRpc = defineRpc({
  name: "morphise.islands.branches",
  input: z.object({ cwd: z.string().min(1) }),
  output: z.object({
    /** e.g. `origin/main`; null when the remote has no HEAD. */
    defaultBranch: z.string().nullable(),
    branches: z.array(z.string()),
  }),
});
