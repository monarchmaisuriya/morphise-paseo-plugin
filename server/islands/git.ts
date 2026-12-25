// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): server/git.ts
import type { RpcInput } from "@getpaseo/plugin";
import { execCommand } from "@getpaseo/plugin/server";
import { isAbsolute } from "node:path";
import type { branchesRpc } from "../../shared/islands/git";

const MAX_BRANCHES = 300;

async function git(cwd: string, args: string[]): Promise<string> {
  // execFile without a shell: `cwd` and refs are never interpreted.
  const { stdout } = await execCommand("git", ["-C", cwd, ...args], { timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
  return stdout;
}

export async function listBranches({ cwd }: RpcInput<typeof branchesRpc>) {
  if (!isAbsolute(cwd)) throw new Error("Project path must be absolute");
  const refs = await git(cwd, [
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname:short)",
    "refs/heads",
    "refs/remotes",
  ]);
  const branches = refs
    .split("\n")
    .map((line) => line.trim())
    .filter((name) => name && !name.endsWith("/HEAD") && name !== "origin")
    .slice(0, MAX_BRANCHES);
  let defaultBranch: string | null = null;
  try {
    defaultBranch = (await git(cwd, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])).trim() || null;
  } catch {
    /* no remote HEAD: Paseo falls back to its own default */
  }
  return { defaultBranch, branches };
}
