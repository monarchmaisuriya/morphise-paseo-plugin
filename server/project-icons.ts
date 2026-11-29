import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { readProjectIcon } from "../shared/project-icons";
import { constants } from "node:fs";
import { open, opendir, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import { loadDependency } from "./polish/media/plugin-require";

const MAX_BYTES = 256 * 1024;
let active = 0;
const waiting: (() => void)[] = [];
const FOLDERS = ["public", "static", "priv/static", "assets", "images", "img", ""];
const NAMES = /^(favicon(?:-[\w-]+)?|favico|icon(?:-[\w-]+)?|app-icon|apple-touch-icon(?:-[\w-]+)?|android-chrome-[\w-]+|safari-pinned-tab|mstile-[\w-]+|logo)\.(svg|png|webp|jpg|jpeg|gif)$/i;
type Pipeline = { resize(options: { width: number; height: number; fit: "inside" }): Pipeline; png(): Pipeline; timeout(options: { seconds: number }): Pipeline; toBuffer(): Promise<Buffer> };
type Sharp = (bytes: Buffer, options: { limitInputPixels: number; failOn: "warning" }) => Pipeline;
const inside = (root: string, file: string) => { const part = relative(root, file); return part !== ".." && !part.startsWith(`..${sep}`) && !isAbsolute(part); };
const absent = (error: unknown) => ["ENOENT", "ENOTDIR", "EACCES", "EPERM", "ELOOP"].includes((error as NodeJS.ErrnoException).code ?? "");

async function entries(folder: string, root: string) {
  try {
    if (!inside(root, await realpath(folder))) return [];
    const directory = await opendir(folder);
    const found = [];
    try {
      for (let i = 0; i < 512; i++) {
        const entry = await directory.read();
        if (!entry) break;
        found.push(entry);
      }
    } finally { await directory.close(); }
    return found.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  } catch (error) { if (absent(error)) return []; throw error; }
}

async function iconBytes(file: string, root: string): Promise<Buffer | null> {
  try {
    const resolved = await realpath(file);
    if (!inside(root, resolved)) return null;
    const info = await stat(resolved);
    if (!info.isFile() || info.nlink !== 1 || info.size === 0 || info.size > MAX_BYTES) return null;
    const handle = await open(resolved, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const opened = await handle.stat();
      const current = await stat(await realpath(file));
      if (!opened.isFile() || opened.nlink !== 1 || opened.size > MAX_BYTES || opened.dev !== info.dev || opened.ino !== info.ino || current.dev !== opened.dev || current.ino !== opened.ino || !inside(root, await realpath(file))) return null;
      const buffer = Buffer.alloc(MAX_BYTES + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead > MAX_BYTES) return null;
      const bytes = buffer.subarray(0, bytesRead);
      if (/\.svg$/i.test(file)) {
        const text = bytes.toString("utf8");
        // Only self-contained SVGs enter the rasterizer. Never forward active markup to clients.
        if (!/<svg[\s>]/i.test(text) || /<!|<\?|<(?:script|foreignObject|image|use|style)\b|\b(?:href|src)\s*=|\bon\w+\s*=|url\s*\(|@import|&(?:#|[a-z])/i.test(text)) return null;
      } else if (!(bytes[0] === 0x89 && bytes[1] === 0x50) && !(bytes[0] === 0xff && bytes[1] === 0xd8) && bytes.toString("ascii", 0, 3) !== "GIF" && bytes.toString("ascii", 0, 4) !== "RIFF") return null;
      return bytes;
    } finally { await handle.close(); }
  } catch (error) { if (absent(error)) return null; throw error; }
}

async function discover(input: { projectId: string; rootPath: string }, { paseo }: PluginHandlerContext): Promise<{ dataUri: string | null }> {
  const deadline = Date.now() + 3000;
  const { projects } = await paseo.projects.list();
  const project = projects.find((item) => item.projectId === input.projectId && item.projectRootPath === input.rootPath);
  if (!project || !isAbsolute(project.projectRootPath)) return { dataUri: null };
  let root: string;
  try { root = await realpath(project.projectRootPath); }
  catch (error) { if (absent(error)) return { dataUri: null }; throw error; }
  const folders = FOLDERS.map((folder) => join(root, folder));
  for (const container of ["packages", "apps"]) {
    for (const entry of await entries(join(root, container), root)) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        for (const folder of FOLDERS) { if (folders.length < 64) folders.push(join(root, container, entry.name, folder)); }
      }
    }
  }
  let attempts = 0;
  let sharp: Sharp | undefined;
  for (const folder of folders) {
    if (Date.now() >= deadline) throw new Error("Project icon discovery exceeded 3 seconds");
    const candidates = (await entries(folder, root)).filter((entry) => NAMES.test(entry.name));
    candidates.sort((a, b) => Number(!/^favicon\./i.test(a.name)) - Number(!/^favicon\./i.test(b.name)) || Number(!/\.svg$/i.test(a.name)) - Number(!/\.svg$/i.test(b.name)));
    for (const entry of candidates) {
      if (++attempts > 32) return { dataUri: null };
      if (Date.now() >= deadline) throw new Error("Project icon discovery exceeded 3 seconds");
      const bytes = await iconBytes(join(folder, entry.name), root);
      if (!bytes) continue;
      sharp ??= await loadDependency<Sharp>("sharp");
      try {
        const png = await sharp(bytes, { limitInputPixels: 4_000_000, failOn: "warning" }).resize({ width: 64, height: 64, fit: "inside" }).png().timeout({ seconds: 1 }).toBuffer();
        return { dataUri: `data:image/png;base64,${png.toString("base64")}` };
      } catch (error) { console.warn(`[morphise] project icon rejected for ${input.projectId}: ${error instanceof Error ? error.message : String(error)}`); }
    }
  }
  return { dataUri: null };
}

export async function projectIcon(input: { projectId: string; rootPath: string }, context: PluginHandlerContext): Promise<{ dataUri: string | null }> {
  if (active >= 4) {
    if (waiting.length >= 128) throw new Error("Project icon reader is busy (128 waiting requests)");
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else active++;
  try { return await discover(input, context); }
  finally { const next = waiting.shift(); if (next) next(); else active--; }
}

export function registerProjectIcons(server: PluginServerContext): void {
  server.handle(readProjectIcon, projectIcon);
}
