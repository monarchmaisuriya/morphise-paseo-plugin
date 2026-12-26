/// <reference types="node" />
// Which of the plan files a chat touched may be offered for the Trash: its own, still there, in its folder, outside git.
import { lstat, realpath } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { PlanFile } from "../shared/chat-brief";
import { fileIdentity, isInside } from "./machine-cleaner/fs";

/** Runs git and gives its exit code; null when it could not run. */
export type Git = (cwd: string, args: string[]) => Promise<number | null>;
const UNTRACKED = 1, FATAL = 128;

/** Whether a folder or one above it holds a `.git`. Git's own code 128 cannot tell: every fatal error has it. */
async function inRepository(folder: string): Promise<boolean> {
  const found = await lstat(join(folder, ".git")).then(() => true, (error: NodeJS.ErrnoException) => { if (error.code === "ENOENT") return false; throw error; });
  return found || (dirname(folder) !== folder && inRepository(dirname(folder)));
}

/** The real path of a plan file that may be offered; null for any other. */
async function offered(file: PlanFile, cwd: string, git: Git): Promise<PlanFile | null> {
  if (!file.created) return null;
  try {
    const path = resolve(cwd, file.path);
    const info = await lstat(path);
    if (!info.isFile()) return null;
    const real = await realpath(path);
    if (!isInside(real, await realpath(cwd))) return null;
    // A tracked file is part of the work: it goes with a commit, not to the Trash.
    const tracked = await git(dirname(real), ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", real]);
    return tracked === UNTRACKED || (tracked === FATAL && !(await inRepository(dirname(real)))) ? { ...file, path: real, identity: fileIdentity(info) } : null;
  } catch { return null; }
}

export async function ownPlanFiles(files: readonly PlanFile[], cwd: string, git: Git): Promise<PlanFile[]> {
  const paths = await Promise.all(files.map((file) => offered(file, cwd, git)));
  return paths.filter((entry): entry is PlanFile => entry !== null);
}
