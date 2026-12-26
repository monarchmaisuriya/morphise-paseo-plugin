import { lstat, opendir, realpath, statfs } from "node:fs/promises";
import { arch, freemem, homedir, loadavg, totalmem } from "node:os";
import { basename, dirname, join } from "node:path";
import type { Inspection, Report } from "../../shared/machine-cleaner/cleanup";
import { expandHome, fileIdentity, isInside } from "./fs";
import { metadata, reviewInstallers } from "./installer-review";
import { installerCandidate } from "./large-files";
import type { CleanerPaseo, ScanOptions } from "./options";
import { collectReferencedDirectories, isReferenced } from "./projects";

const projectRules = new Map([
  ["node_modules", "package.json"], [".next", "package.json"], ["target", "Cargo.toml"],
  [".gradle", "build.gradle"], ["Pods", "Podfile"], [".build", "Package.swift"],
  ["build", "CMakeLists.txt"], ["__pycache__", "pyproject.toml"],
]);
const toolRules = [
  [".npm/_cacache", "npm · downloads again"], [".cache/pip", "pip · downloads again"],
  [".gradle/caches", "Gradle · rebuilds and downloads dependencies"],
  ["Library/Caches/Homebrew", "Homebrew · downloads again"],
  ["Library/Developer/CoreSimulator/Caches", "Simulator · rebuilds caches"],
  ["Library/Developer/Xcode/DerivedData", "Xcode · rebuilds indexes and builds"],
  ["Library/Developer/Xcode/Archives", "Protected · keep release archives"],
  ["Library/Application Support/MobileSync/Backup", "Protected · keep device backups"],
  ["Library/Logs", "Logs · keep diagnostic history"], [".cache", "Temporary files · verify ownership"],
] as const;

export async function inspect(input: Inspection, options: ScanOptions, paseo: CleanerPaseo | null, signal: AbortSignal): Promise<Report> {
  const { mode, path } = input;
  const report: Report = { rows: [], warnings: [] };
  const { rows, warnings } = report;
  const now = Date.now(), end = now + 12000;
  const stale = now - 30 * 86400000;
  const roots = options.largeFileRoots.map(expandHome);
  const excluded = (file: string) => options.excludedPaths.some(parent => isInside(file, parent));
  const projects = new Map<string, Report["rows"][number]>();
  const seen = new Set<string>();
  const identities = new Map<string, string>();
  let remaining = 80000;
  const available = () => {
    signal.throwIfAborted();
    if (--remaining >= 0 && Date.now() < end) return true;
    if (warnings.at(-1) !== "Scan limit reached. Totals are partial.") warnings.push("Scan limit reached. Totals are partial.");
    return false;
  };
  const add = (path: string, detail: string) => {
    const row: Report["rows"][number] = { path, detail, size: 0, allocated: 0 };
    rows.push(row);
    return row;
  };
  const failure = (file: string, error: unknown) => {
    signal.throwIfAborted();
    if (warnings.length < 6) warnings.push(file + " · incomplete (" + ((error as NodeJS.ErrnoException).code ?? "unavailable") + ")");
  };
  async function* entries(dir: string, optional = false) {
    if (excluded(dir) || !available()) return;
    try {
      if (await realpath(dir) !== dir) throw new Error("Linked directory");
      for await (const entry of await opendir(dir)) {
        if (!available()) break;
        const child = join(dir, entry.name);
        if (!entry.isSymbolicLink() && !excluded(child)) yield child;
      }
    } catch (error) {
      if (!optional || (error as NodeJS.ErrnoException).code !== "ENOENT") failure(dir, error);
    }
  }
  signal.throwIfAborted();
  const refs = mode === "projects" ? await collectReferencedDirectories(paseo) : null;
  if (refs && !refs.complete) warnings.push("Active projects could not be verified. Keep all folders.");
  type Row = Report["rows"][number];
  function flag(row: Row, reason: string) {
    if (!row.detail.includes(reason)) row.detail += " · " + reason;
  }
  async function visit(file: string, parent?: Row, device?: number, depth = 0) {
    if (!available() || excluded(file)) return;
    try {
      const info = await lstat(file);
      if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) return;
      if (!depth && !parent && await realpath(file) !== file) throw new Error("Linked root");
      if (device !== undefined && info.dev !== device) {
        if (!warnings.includes("Nested volumes skipped. Add each volume separately.")) warnings.push("Nested volumes skipped. Add each volume separately.");
        return;
      }
      const id = info.dev + ":" + info.ino;
      if (seen.has(id)) return;
      seen.add(id);
      const name = basename(file);
      if (info.isDirectory()) {
        if (depth > 64) { if (warnings.length < 6) warnings.push("Depth limit reached. Totals are partial."); return; }
        if (await realpath(file) !== file) throw new Error("Linked root");
        let row = parent;
        if (mode === "disk" && !row) {
          const stats = await statfs(file);
          row = add(file, "Volume " + info.dev);
          row.volume = String(info.dev);
          row.free = stats.bavail * stats.bsize;
          row.folder = true;
        }
        if (mode === "projects" && !row && projectRules.has(name)) {
          const manifest = join(dirname(file), projectRules.get(name)!);
          if (!excluded(manifest) && (await lstat(manifest).catch(error => {
            if (error.code !== "ENOENT") throw error;
            return null;
          }))?.isFile()) {
            const project = dirname(file);
            row = projects.get(project) ?? add(project, basename(manifest));
            projects.set(project, row);
            flag(row, name);
            if (isReferenced(dirname(file), refs!.directories)) flag(row, "active workspace");
          }
        }
        if (mode === "projects" && row && name === ".git") flag(row, "nested repository");
        if (!row && [".git", "node_modules", ".Trash", "Library"].includes(name) && depth) return;
        if (row && mode === "projects" && info.mtimeMs > stale) flag(row, "recent writes");
        for await (const child of entries(file)) await visit(child, row, info.dev, depth + 1);
        return;
      }
      let row = parent;
      if (mode === "disk" && !row) row = add(file, "File");
      if (mode === "installers" && (installerCandidate(file, info.mtimeMs, now) || (input.archives && /\.zip$/i.test(file) && info.mtimeMs < stale))) {
        row = add(file, "Older than 30 days");
        identities.set(file, fileIdentity(info));
      }
      if (!row) return;
      if (mode === "tools" && (row.path.endsWith("/Logs") || row.path.endsWith("/.cache"))) {
        if (info.mtimeMs > stale || !(/\.(log(\.\d+)?|tmp|temp)$/i.test(name))) return;
      }
      if (mode === "projects") {
        if (info.mtimeMs > stale) flag(row, "recent writes");
        if (name === ".git") flag(row, "nested repository");
        if (/^(\.env|id_rsa)|\.(key|pem|icloud)$/i.test(name)) flag(row, "protected files");
        if (info.uid !== process.getuid?.() || info.nlink > 1) flag(row, "shared or unknown owner");
      }
      row.size += info.size;
      row.allocated += info.blocks * 512;
    } catch (error) { failure(file, error); }
  }
  const home = homedir();
  if (mode === "status") {
    add(arch() + " · " + process.platform, "One-minute load " + loadavg()[0]!.toFixed(1) + " · " + Math.round(100 * freemem() / totalmem()) + "% RAM free. Check Activity Monitor before quitting apps.");
    for (const [dir, detail] of [["/Applications", "Use vendor updates for native builds. Keep signed binaries intact."], [home, "Review snapshots with Time Machine. Keep Docker volumes and credentials."]] as const) {
      if (excluded(dir)) continue;
      try {
        const stats = await statfs(dir);
        const free = stats.bavail * stats.bsize;
        add(dir, (free <= Math.min(stats.blocks * stats.bsize / 10, 20 * 1024 ** 3) ? "Low space · " : "") + detail).free = free;
      } catch (error) { failure(dir, error); }
    }
  } else if (mode === "tools") {
    for (const [relative, detail] of toolRules) {
      const dir = join(home, relative);
      if (excluded(dir) || !available()) continue;
      try {
        if (await realpath(dir) !== dir) throw new Error("Linked directory");
        const row = add(dir, detail);
        await visit(dir, row);
        if (!row.size) rows.pop();
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") failure(dir, error); }
    }
  } else if (mode === "apps") {
    if (process.platform !== "darwin") return { rows, warnings: ["App review requires macOS."] };
    const apps = new Map<string, string[]>();
    for (const dir of ["/Applications", "/System/Applications", join(home, "Applications")]) {
      for await (const app of entries(dir, true)) {
        if (!app.endsWith(".app")) continue;
        const plist = join(app, "Contents/Info.plist");
        if (excluded(plist)) continue;
        try {
          if (await realpath(plist) !== plist) throw new Error("Linked metadata");
          const id = await metadata("/usr/bin/plutil", ["-extract", "CFBundleIdentifier", "raw", "-o", "-", plist], signal);
          apps.set(id, [...(apps.get(id) ?? []), app]);
        } catch (error) { failure(app, error); }
      }
    }
    for (const folder of ["Caches", "Application Support", "Containers", "Group Containers"]) {
      for await (const dir of entries(join(home, "Library", folder), true)) {
        const id = basename(dir);
        if (!/^[\w-]+\.[\w.-]+$/.test(id)) continue;
        const matches = apps.get(id);
        const detail = folder === "Group Containers" ? "Shared · protected" : matches ? matches.join(", ") : "No exact match in standard folders · ownership unknown";
        await visit(dir, add(dir, detail));
      }
    }
  } else {
    if (mode === "installers" && !options.scanInstallers) return { rows, warnings: ["Enable Include older installers in General → Cleaner."] };
    if (!roots.length) warnings.push("Choose scan folders in General → Cleaner.");
    if (path !== undefined) {
      if (mode !== "disk" || excluded(path) || !roots.some(root => isInside(path, root)) || await realpath(path) !== path) throw new Error("Choose a folder within the configured roots.");
      for await (const file of entries(path)) await visit(file);
    } else {
      for (const root of roots.sort((a,b) => a.length - b.length)) await visit(root);
    }
    if (mode === "installers") {
      rows.sort((a,b) => b.size - a.size);
      if (rows.length > 200) { rows.length = 200; warnings.push("Comparing the largest 200 files only."); }
      await reviewInstallers(report, identities, signal, end);
    }
  }
  signal.throwIfAborted();
  rows.sort((a,b) => b.allocated - a.allocated || b.size - a.size);
  if (rows.length > 200) { warnings.push("Showing the largest 200 entries."); rows.length = 200; }
  return { rows, warnings: [...new Set(warnings)] };
}
