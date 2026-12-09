import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { chmod, lstat, mkdir, open, readdir, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
// The package main is a UMD wrapper that esbuild cannot follow; Paseo bundles plugin servers from source.
import { applyEdits, modify, parse as parseJsonc, type ParseError } from "jsonc-parser/lib/esm/main.js";
import { parse as parseToml, patch as patchToml, stringify as stringifyToml, TomlFormat } from "@decimalturn/toml-patch";
import { record } from "./context";
import { ConfigError, valueAt, type Edit } from "./codecs";
import type { SourceFormat } from "./sources";

export const MAX_CONFIG_BYTES = 8 * 1024 * 1024;
const BACKUPS_PER_FILE = 20;
type RecordValue = Record<string, unknown>;
export type FileState = "ok" | "absent" | "invalid" | "too-large" | "unreadable";
export interface LoadedFile { path: string; state: FileState; revision: string; text: string; value: RecordValue }
const queues = new Map<string, Promise<unknown>>();

export const revisionOf = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

export function parseDocument(text: string, format: SourceFormat, lenient: boolean): RecordValue {
  if (!text.trim()) return {};
  if (format === "toml") {
    let value: unknown;
    try { value = parseToml(text); } catch { throw new ConfigError("The configuration file could not be parsed."); }
    if (!record(value)) throw new ConfigError("The configuration file could not be parsed.");
    return value;
  }
  const errors: ParseError[] = [];
  const value = parseJsonc(text, errors, { allowTrailingComma: lenient, disallowComments: !lenient, allowEmptyContent: true });
  if (errors.length || !record(value)) throw new ConfigError("The configuration file could not be parsed.");
  return value;
}

async function readBytes(path: string): Promise<Buffer | null> {
  let handle;
  try { handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK); }
  catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return null;
    throw error;
  }
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new ConfigError("The configuration path is not a regular file.");
    if (info.size > MAX_CONFIG_BYTES) throw new ConfigError("The configuration file is larger than 8 MiB and is not editable here.");
    const buffer = Buffer.alloc(Math.min(info.size, MAX_CONFIG_BYTES) + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length > MAX_CONFIG_BYTES || length !== info.size) throw new ConfigError("The configuration file changed while it was being read. Refresh and try again.");
    return buffer.subarray(0, length);
  } finally { await handle.close(); }
}

export async function loadFile(path: string, format: SourceFormat, lenient: boolean): Promise<LoadedFile> {
  let bytes: Buffer | null;
  try { bytes = await readBytes(path); } catch (error) {
    const message = error instanceof ConfigError ? error.message : "";
    return { path, state: message.includes("8 MiB") ? "too-large" : "unreadable", revision: "unreadable", text: "", value: {} };
  }
  if (!bytes) return { path, state: "absent", revision: "absent", text: "", value: {} };
  const text = bytes.toString("utf8");
  try { return { path, state: "ok", revision: revisionOf(bytes), text, value: parseDocument(text, format, lenient) }; }
  catch { return { path, state: "invalid", revision: revisionOf(bytes), text, value: {} }; }
}

function indentation(text: string): { insertSpaces: boolean; tabSize: number } {
  const line = text.split("\n").find(item => /^[ \t]+\S/.test(item));
  if (!line) return { insertSpaces: true, tabSize: 2 };
  if (line.startsWith("\t")) return { insertSpaces: false, tabSize: 1 };
  return { insertSpaces: true, tabSize: Math.min(8, line.length - line.trimStart().length) };
}

function setPath(target: RecordValue, path: string[], value: unknown) {
  let current = target;
  for (const key of path.slice(0, -1)) {
    if (!record(current[key])) current[key] = {};
    current = current[key] as RecordValue;
  }
  const last = path[path.length - 1]!;
  if (value === undefined) delete current[last]; else current[last] = value;
}

export function applyDocumentEdits(text: string, format: SourceFormat, lenient: boolean, edits: Edit[], initial = "{}\n"): string {
  if (format === "toml") {
    // The patcher would place a whole new table as a dotted key at the top of the file, so new
    // two-level tables (one server) are appended as their own sections instead.
    // Only when the parent table is a [section] (or absent); an inline parent table is patched in place.
    const inlineParent = (key: string) => new RegExp(`^\\s*"?${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"?\\s*=`, "m").test(text);
    const appended = edits.filter(edit => edit.path.length === 2 && record(edit.value) && !record(valueAt(parseDocument(text, "toml", lenient), edit.path)) && !inlineParent(edit.path[0]!));
    const value = text.trim() ? parseDocument(text, "toml", lenient) : {};
    for (const edit of edits) if (!appended.includes(edit)) setPath(value, edit.path, edit.value);
    let next = text.trim() ? patchToml(text, value, TomlFormat.autoDetectFormat(text)) : "";
    const sections = TomlFormat.default();
    sections.inlineTableStart = 3;
    for (const edit of appended) {
      const eol = text.includes("\r\n") ? "\r\n" : "\n";
      const block = stringifyToml({ [edit.path[0]!]: { [edit.path[1]!]: edit.value } }, sections).replace(/^\[[^\]\n]+\]\n\n/, "").replace(/\n/g, eol);
      next = `${next.replace(/(\r?\n)*$/, next ? eol + eol : "")}${block}`;
    }
    return next;
  }
  let next = text.trim() ? text : initial;
  // The formatter re-scans the whole enclosing line, which is quadratic on minified files; those stay minified.
  const minified = next.split("\n").some(line => line.length > 4096);
  const formattingOptions = minified ? undefined : { ...indentation(next), eol: next.includes("\r\n") ? "\r\n" : "\n" };
  for (const edit of edits) next = applyEdits(next, modify(next, edit.path, edit.value, { formattingOptions }));
  return next;
}

// Per-file serialized writes. A write is refused when the file no longer matches the revision the caller saw,
// both before the edit and again immediately before the atomic rename.
export async function writeFileChange(options: {
  path: string; format: SourceFormat; lenient: boolean; expected: string; mustExist?: string; backupDirectory: string; initial?: string;
  edit(value: RecordValue, text: string): Edit[]; verify(value: RecordValue): void;
}): Promise<string> {
  let target = options.path;
  try { target = await realpath(options.path); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new ConfigError("The configuration file could not be opened.");
    let link = false;
    try { link = (await lstat(options.path)).isSymbolicLink(); } catch { /* Absent: created below. */ }
    if (link) throw new ConfigError("The configuration file is a link to a missing file. Create the target file first.");
  }
  const previous = queues.get(target) ?? Promise.resolve();
  const run = previous.then(() => commit(target, options));
  const settled = run.then(() => {}, () => {});
  queues.set(target, settled);
  void settled.then(() => { if (queues.get(target) === settled) queues.delete(target); });
  return run;
}

async function commit(target: string, options: Parameters<typeof writeFileChange>[0]): Promise<string> {
  const bytes = await readBytes(target);
  const current = bytes ? revisionOf(bytes) : "absent";
  if (current !== options.expected) throw new ConfigError("The configuration file changed elsewhere. Refresh and try again.");
  let mode = 0o600;
  if (bytes) {
    const info = await stat(target);
    if (typeof process.getuid === "function" && info.uid !== process.getuid()) throw new ConfigError("The configuration file belongs to another user and is not editable here.");
    mode = info.mode & 0o777;
  } else {
    const parent = dirname(target);
    try { const info = await stat(parent); if (!info.isDirectory()) throw new ConfigError("The configuration folder is not a directory."); }
    catch (error) {
      if (error instanceof ConfigError) throw error;
      // A project file may create its own subfolder (.codex, .github), never the project folder itself.
      if (options.mustExist) { try { await stat(options.mustExist); } catch { throw new ConfigError("The project folder for this configuration file does not exist."); } }
      await mkdir(parent, { recursive: true, mode: 0o700 });
    }
  }
  const text = bytes ? bytes.toString("utf8") : "";
  const lenient = options.lenient;
  const value = text.trim() ? parseDocument(text, options.format, lenient) : {};
  const nextText = applyDocumentEdits(text, options.format, lenient, options.edit(value, text), options.initial);
  if (Buffer.byteLength(nextText) > MAX_CONFIG_BYTES) throw new ConfigError("The configuration file would exceed 8 MiB.");
  let parsed: RecordValue;
  try { parsed = parseDocument(nextText, options.format, lenient); } catch { throw new ConfigError("The change would produce an invalid configuration file, so it was not saved."); }
  options.verify(parsed);
  if (bytes) await backup(options.backupDirectory, target, bytes);
  const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
  const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, mode);
  let renamed = false;
  try {
    try { await handle.chmod(mode); await handle.writeFile(nextText); await handle.sync(); } finally { await handle.close(); }
    const again = await readBytes(target);
    if ((again ? revisionOf(again) : "absent") !== current) throw new ConfigError("The configuration file changed elsewhere while saving. Nothing was changed; refresh and try again.");
    await rename(temporary, target);
    renamed = true;
  } finally { if (!renamed) await unlink(temporary).catch(() => undefined); }
  return revisionOf(nextText);
}

async function backup(directory: string, target: string, bytes: Buffer) {
  const folder = join(directory, revisionOf(target).slice(0, 16));
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  await chmod(folder, 0o700);
  await writeFile(join(folder, "original-path.txt"), `${target}\n`, { mode: 0o600 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(join(folder, `${stamp}-${randomUUID().slice(0, 8)}-${basename(target)}`), bytes, { mode: 0o600, flag: "wx" });
  const copies = (await readdir(folder)).filter(name => name !== "original-path.txt").sort();
  for (const name of copies.slice(0, Math.max(0, copies.length - BACKUPS_PER_FILE))) await unlink(join(folder, name));
}
