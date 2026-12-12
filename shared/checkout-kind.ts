// Paseo's workspace `kind` (PluginWorkspaceSnapshot): "local_checkout" (sent as "checkout" by some hosts) is the project's
// own git folder, "worktree" a git worktree beside it, "directory" a folder outside git.

/** Whether a workspace is its project's main checkout rather than a worktree. */
export const isMainCheckout = (workspace: { kind: string }) => workspace.kind === "local_checkout" || workspace.kind === "checkout";

export const MAIN_CHECKOUT_LABEL = "Main checkout";
