import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// Independent projects: a named project made of several Git repositories. Every workspace in one is a task folder with one
// worktree per repository on the same branch; the user's own checkouts are never edited. The daemon side is
// server/independent-projects.ts.

/** A member's folder name in every task: lowercase letters, digits, dot, dash and underscore, starting with a letter or digit. */
export const MEMBER_NAME = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const PROJECT_NAME_MAX = 80;

export function checkProjectName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a project name";
  if (trimmed.length > PROJECT_NAME_MAX) return `Use at most ${PROJECT_NAME_MAX} characters`;
  return null;
}

export function checkMemberName(name: string): string | null {
  if (name === "." || name === ".." || !MEMBER_NAME.test(name)) return "Use 1 to 40 lowercase letters, digits, dots, dashes or underscores";
  return null;
}

/** Git URLs Morphise clones: https, ssh, scp-like (git@host:owner/repo) and file. Never an option, never a local transport helper. */
export function isCloneUrl(value: string): boolean {
  const url = value.trim();
  if (!url || url.startsWith("-") || /\s/.test(url)) return false;
  if (/^(https|ssh|file):\/\/[^\s]+$/i.test(url)) return true;
  return /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[^\s]+$/.test(url);
}

/** The folder name a member gets by default: the last part of its URL or path, without ".git", made safe. */
export function memberNameFrom(source: string): string {
  const last = source.trim().replace(/[\\/]+$/, "").split(/[/:\\]/).pop() ?? "";
  const name = last.replace(/\.git$/i, "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 40);
  return name || "repo";
}

const member = z.object({ name: z.string(), kind: z.enum(["url", "path"]), source: z.string() });
export type IndependentMember = z.output<typeof member>;
const project = z.object({ id: z.string(), name: z.string(), anchor: z.string(), projectId: z.string().nullable(), members: z.array(member) });
export type IndependentProject = z.output<typeof project>;

const result = <T extends z.ZodRawShape>(shape: T) => z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), ...shape }), z.object({ ok: z.literal(false), error: z.string() })]);

export const listIndependentProjects = defineRpc({ name: "morphise.independent-projects.list", input: z.object({}), output: z.object({ projects: z.array(project) }) });
export const createIndependentProject = defineRpc({ name: "morphise.independent-projects.create", input: z.object({ name: z.string().max(200) }), output: result({ project }) });
// `skipped` and `kept`: open workspaces (by their folder name) the change didn't reach, and why is in the daemon log. Optional, as older
// daemons don't send them.
export const addIndependentMember = defineRpc({ name: "morphise.independent-projects.add-member", input: z.object({ id: z.string().max(64), source: z.string().max(2000), name: z.string().max(80).optional() }), output: result({ project, skipped: z.array(z.string()).optional() }) });
export const removeIndependentMember = defineRpc({ name: "morphise.independent-projects.remove-member", input: z.object({ id: z.string().max(64), name: z.string().max(80) }), output: result({ project, kept: z.array(z.string()).optional() }) });
