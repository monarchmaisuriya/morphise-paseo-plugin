import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { promisify } from "node:util";
import type { Report } from "../../shared/machine-cleaner/cleanup";
import { fileIdentity } from "./fs";

const execute = promisify(execFile);
export async function metadata(program: string, args: string[], signal?: AbortSignal) {
  const result = await execute(program, args, { signal, timeout: 1800, maxBuffer: 256 * 1024, env: { PATH: "/usr/bin:/usr/sbin:/bin", LC_ALL: "C" } });
  return result.stdout.trim();
}

export async function mountedImages(signal?: AbortSignal) {
  const output = await metadata("/usr/bin/hdiutil", ["info"], signal);
  const paths = [...output.matchAll(/^image-path\s*:\s*(.+)$/gm)].map(m => m[1]!.trim());
  if (!output.includes("framework") || (output.includes("image-path") && !paths.length)) throw new Error("Unknown disk image state");
  return Promise.all(paths.map(path => realpath(path)));
}

type Row = Report["rows"][number];
export async function reviewInstallers(report: Report, identities: Map<string, string>, signal: AbortSignal, end: number) {
  const groups = new Map<string, Row[]>();
  const sizes = new Map<number, number>();
  for (const row of report.rows) sizes.set(row.size, (sizes.get(row.size) ?? 0) + 1);
  let budget = 512 * 1024 ** 2;
  const mounted = process.platform === "darwin" ? await mountedImages(signal).catch(() => null) : null;
  for (const row of report.rows) {
    signal.throwIfAborted();
    if (Date.now() >= end) { report.warnings.push("Installer details incomplete. Choose a smaller folder."); break; }
    const path = row.path;
    try {
      const check = async () => {
        if (await realpath(path) !== path || fileIdentity(await lstat(path)) !== identities.get(path)) throw new Error("Changed");
      };
      await check();
      if (/\.(iso|dmg)$/i.test(path)) {
        row.detail = mounted ? mounted.includes(path) ? "Mounted · keep" : "No matching mount path" : "Mount state unknown";
      } else if (/\.m?pkg$/i.test(path) && process.platform === "darwin") {
        const signature = await metadata("/usr/sbin/pkgutil", ["--check-signature", path], signal);
        row.detail = [signature.match(/Status: (.+)/)?.[1] ?? "Signature unknown", signature.match(/1\. (.+)/)?.[1]].filter(Boolean).join(" · ");
      } else if (/\.zip$/i.test(path)) {
        const entries = (await metadata("/usr/bin/unzip", ["-Z1", path], signal)).split("\n");
        row.detail = entries.length + " entries · " + entries.slice(0, 3).map(name => name.slice(0, 60)).join(", ");
      }
      await check();
      if (sizes.get(row.size)! < 2) continue;
      if (!row.size || row.size > budget) { row.detail += " · comparison skipped"; continue; }
      budget -= row.size;
      const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        if (fileIdentity(await file.stat()) !== identities.get(path)) throw new Error("Changed");
        const hash = createHash("sha256");
        for await (const chunk of file.createReadStream({ signal, end: row.size - 1, autoClose: false })) {
          if (Date.now() >= end) throw new Error("Time limit");
          hash.update(chunk);
        }
        await check();
        const key = hash.digest("hex");
        const list = groups.get(key) ?? [];
        list.push(row);
        groups.set(key, list);
      } finally { await file.close(); }
    } catch {
      signal.throwIfAborted();
      row.detail = "Changed or could not verify · keep";
      report.warnings.push("Some installer checks were incomplete.");
    }
  }
  let group = 0;
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    group++;
    for (const row of rows) row.detail += " · Duplicate group " + group + " (" + rows.length + " copies)";
  }
}
