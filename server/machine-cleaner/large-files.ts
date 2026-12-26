// Adapted from Machine Cleaner by dutchakdev (MIT, v1.2.0, commit 62f34eded9088a0869cd40b2e1889606605e3329); see NOTICE.md.
import type { Stats } from "node:fs";
import { lstat, opendir, realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { Artifact, ArtifactFact } from "../../shared/machine-cleaner/cleanup";
import { fact, isoFrom, modifiedFact } from "./facts";
import { errorMessage, expandHome, fileIdentity, isInside } from "./fs";

interface LargeFileScan {
  artifacts: Artifact[];
  roots: string[];
  truncated: boolean;
  warnings: string[];
}

const LARGE_FILE_SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  ".cache",
  "Library",
  "Caches",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".turbo",
  ".svelte-kit",
  "target",
  "DerivedData",
  ".venv",
  "venv",
  "__pycache__",
  "Pods",
  "vendor",
  ".gradle",
  ".cargo",
  ".rustup",
  "Applications",
  "System",
  "Volumes",
  "private",
  ".Trash",
]);

const LARGE_FILE_ENTRY_CAP = 150_000;

const LARGE_FILE_TIME_MS = 15_000;

const LARGE_FILE_RESULT_CAP = 200;

export function installerCandidate(path: string, modified: number, now: number) {
  return /\.(dmg|pkg|mpkg|iso|xip)$/i.test(path) && now - modified >= 30 * 86400000;
}

/**
 * Walks only the configured roots, skips build and dependency folders, and keeps the largest
 * files. The walk is capped by entries, time and result count so a careless root cannot hang the
 * daemon.
 */
export async function collectLargeFiles(
  roots: readonly string[],
  thresholdBytes: number,
  now: number,
  excludedPaths: readonly string[] = [],
  scanInstallers = false,
): Promise<LargeFileScan> {
  const visited: string[] = [];
  const warnings: string[] = [];
  const found: Array<{ path: string; size: number; mtimeMs: number; identity: string; installer: boolean }> = [];
  const installers: typeof found = [];
  const seenFiles = new Set<string>();
  const consider = (path: string, info: Stats) => {
    const installer = scanInstallers && installerCandidate(path, info.mtimeMs, now);
    if (!info.isFile() || (!installer && info.size < thresholdBytes) || seenFiles.has(path)) return;
    seenFiles.add(path);
    const list = installer ? installers : found;
    list.push({ path, size: info.size, mtimeMs: info.mtimeMs, identity: fileIdentity(info), installer });
    if (list.length > LARGE_FILE_RESULT_CAP * 4) {
      list.sort((left, right) => right.size - left.size);
      list.length = LARGE_FILE_RESULT_CAP;
      truncated = true;
    }
  };
  let entries = 0;
  let truncated = false;
  const seenRoots = new Set<string>();
  const globalDeadline = Date.now() + 22_000;

  const excluded = (path: string) => excludedPaths.some((parent) => isInside(path, parent));

  for (const rawRoot of roots) {
    if (Date.now() > globalDeadline) {
      truncated = true;
      break;
    }
    const root = resolve(expandHome(rawRoot));
    if (excluded(root) || seenRoots.has(root)) continue;
    seenRoots.add(root);
    const info = await lstat(root).catch(() => null);
    if (!info || info.isSymbolicLink()) continue;
    const canonical = await realpath(root).catch(() => null);
    if (!canonical || excluded(canonical)) continue;
    visited.push(root);
    if (info.isFile()) {
      consider(root, info);
      continue;
    }
    if (!info.isDirectory()) continue;

    const startedAt = Date.now();
    const stack: string[] = [root];
    while (stack.length > 0) {
      if (
        entries >= LARGE_FILE_ENTRY_CAP ||
        Date.now() - startedAt > LARGE_FILE_TIME_MS ||
        Date.now() > globalDeadline
      ) {
        truncated = true;
        break;
      }
      const directory = stack.pop()!;
      let handle;
      try {
        handle = await opendir(directory);
      } catch (error) {
        warnings.push(`Could not read ${directory}: ${errorMessage(error)}`);
        continue;
      }
      for await (const entry of handle) {
        entries += 1;
        if (entries >= LARGE_FILE_ENTRY_CAP) {
          truncated = true;
          break;
        }
        const child = join(directory, entry.name);
        if (excluded(child) || entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (entry.name.startsWith(".") || LARGE_FILE_SKIP_DIRS.has(entry.name)) continue;
          stack.push(child);
          continue;
        }
        if (!entry.isFile()) continue;
        let fileInfo;
        try {
          fileInfo = await lstat(child);
        } catch {
          continue;
        }
        consider(child, fileInfo);
      }
    }
  }

  const top = [found, installers].flatMap(list => {
    if (list.length > LARGE_FILE_RESULT_CAP) truncated = true;
    return list.sort((left, right) => right.size - left.size).slice(0, LARGE_FILE_RESULT_CAP);
  });
  const artifacts = top.map<Artifact>((file) => {
    const extension = file.path.includes(".") ? file.path.slice(file.path.lastIndexOf(".") + 1) : "";
    const facts: ArtifactFact[] = [modifiedFact(file.mtimeMs, now)];
    if (file.installer) facts.unshift(fact("Review", "Installer or disk image · 30+ days", "muted"));
    if (extension.length > 0 && extension.length <= 8) {
      facts.push(fact("Type", extension.toUpperCase(), "muted"));
    }
    facts.push(fact("Folder", dirname(file.path), "muted"));
    return {
      id: `large-file:${file.path}`,
      kind: "large-file",
      title: basename(file.path),
      detail: file.path,
      path: file.path,
      bytes: file.size,
      bytesKnown: true,
      updatedAt: isoFrom(file.mtimeMs),
      facts,
      risk: "destructive",
      selected: false,
      meta: { identity: file.identity },
    };
  });
  return { artifacts, roots: visited, truncated, warnings };
}
