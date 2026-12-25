/// <reference types="node" />
// Which of the plan files a chat touched may be offered for the Trash: its own, still there, in its folder, outside git.
import { lstat, realpath } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { PlanFile } from "../shared/chat-brief";
import { isInside } from "./machine-cleaner/fs";

/** Runs git and gives its exit code; null when it could not run. */
export type Git = (cwd: string, args: string[]) => Promise<number | null>;
const NOT_A_REPOSITORY = 128;

/** The real path of a plan file that may be offered; null for any other. */
async function offered(file: PlanFile, cwd: string, git: Git): Promise<string | null> {
  if (!file.created) return null;
  try {
    const path = resolve(cwd, file.path);
    if (!(await lstat(path)).isFile()) return null;
    const real = await realpath(path);
    if (!isInside(real, await realpath(cwd))) return null;
    // A tracked file is part of the work: it goes with a commit, not to the Trash.
    const tracked = await git(dirname(real), ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", real]);
    return tracked === 1 || tracked === NOT_A_REPOSITORY ? real : null;
  } catch { return null; }
}

export async function ownPlanFiles(files: readonly PlanFile[], cwd: string, git: Git): Promise<PlanFile[]> {
  const paths = await Promise.all(files.map((file) => offered(file, cwd, git)));
  return files.flatMap((file, index) => (paths[index] ? [{ ...file, path: paths[index]! }] : []));
}
