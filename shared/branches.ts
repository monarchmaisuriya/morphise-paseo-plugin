// Adapted from finly/paseo-branch-plus, MIT, commit 21e71efb6b138d0514bb9c11cd74f5acdc495b65. See NOTICE.md.
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const ORIGIN_MAIN = "refs/remotes/origin/main";
export const localBranch = z.object({ name: z.string(), oid: z.string(), upstream: z.string(), kind: z.enum(["local", "gone", "tracked"]), worktree: z.string().nullable(), symbolic: z.boolean(), protected: z.boolean(), merged: z.boolean().nullable(), ahead: z.number().int().nonnegative().nullable(), subject: z.string(), date: z.number(), });
export type LocalBranch = z.infer<typeof localBranch>;
export const deletable = (branch: LocalBranch) => !branch.worktree && !branch.symbolic && !branch.protected && branch.kind !== "tracked";
const project = z.object({ projectId: z.string().min(1).max(512) }).strict();
export const cleanupBranches = defineRpc({ name: "branches.cleanup-list", input: project, output: z.object({ branches: z.array(localBranch), mainAvailable: z.boolean() }) });
export const deleteBranches = defineRpc({ name: "branches.cleanup-delete", input: project.extend({ confirmed: z.literal(true), branches: z.array(z.object({ name: z.string().min(1).max(1024).refine((s) => !s.startsWith("-") && !/[\x00-\x1f]/.test(s)), oid: z.string().regex(/^[0-9a-f]{40,64}$/) }).strict()).min(1).max(20).refine((list) => new Set(list.map((b) => b.name)).size === list.length, "Duplicate branch selection") }).strict(), output: z.object({ results: z.array(z.object({ name: z.string(), status: z.enum(["deleted", "skipped", "failed"]), error: z.string().optional() })) }) });
