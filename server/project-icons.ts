import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
import { githubAvatar, projectGitHubOwners, readProjectIcon } from "../shared/project-icons";
import { constants } from "node:fs";
import { open, opendir, readdir, readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { loadDependency } from "./polish/media/plugin-require";
import { createGitHubAvatars, gitHubOwner } from "./github-avatars";

type IconInput = { projectId: string; rootPath: string; githubAvatar?: boolean };
type Avatars = { read(owner: string): Promise<Buffer | null> };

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

// The registered project's real root, or null when this daemon does not list the project at that root.
async function registeredRoot(input: IconInput, { paseo }: PluginHandlerContext): Promise<string | null> {
  const { projects } = await paseo.projects.list();
  const project = projects.find((item) => item.projectId === input.projectId && item.projectRootPath === input.rootPath);
  if (!project || !isAbsolute(project.projectRootPath)) return null;
  try { return await realpath(project.projectRootPath); }
  catch (error) { if (absent(error)) return null; throw error; }
}

async function rasterize(bytes: Buffer): Promise<string> {
  const sharp = await loadDependency<Sharp>("sharp");
  const png = await sharp(bytes, { limitInputPixels: 4_000_000, failOn: "warning" }).resize({ width: 64, height: 64, fit: "inside" }).png().timeout({ seconds: 1 }).toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

async function discover(input: IconInput, root: string): Promise<{ dataUri: string | null }> {
  const deadline = Date.now() + 3000;
  const folders = FOLDERS.map((folder) => join(root, folder));
  for (const container of ["packages", "apps"]) {
    for (const entry of await entries(join(root, container), root)) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        for (const folder of FOLDERS) { if (folders.length < 64) folders.push(join(root, container, entry.name, folder)); }
      }
    }
  }
  let attempts = 0;
  for (const folder of folders) {
    if (Date.now() >= deadline) throw new Error("Project icon discovery exceeded 3 seconds");
    const candidates = (await entries(folder, root)).filter((entry) => NAMES.test(entry.name));
    candidates.sort((a, b) => Number(!/^favicon\./i.test(a.name)) - Number(!/^favicon\./i.test(b.name)) || Number(!/\.svg$/i.test(a.name)) - Number(!/\.svg$/i.test(b.name)));
    for (const entry of candidates) {
      if (++attempts > 32) return { dataUri: null };
      if (Date.now() >= deadline) throw new Error("Project icon discovery exceeded 3 seconds");
      const bytes = await iconBytes(join(folder, entry.name), root);
      if (!bytes) continue;
      try {
        return { dataUri: await rasterize(bytes) };
      } catch (error) { console.warn(`[morphise] project icon rejected for ${input.projectId}: ${error instanceof Error ? error.message : String(error)}`); }
    }
  }
  return { dataUri: null };
}

async function inSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= 4) {
    if (waiting.length >= 128) throw new Error("Project icon reader is busy (128 waiting requests)");
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else active++;
  try { return await work(); }
  finally { const next = waiting.shift(); if (next) next(); else active--; }
}

// `remote.origin.url` as `git remote get-url` reports it (with insteadOf rewrites), run with an argument list, never a shell.
export const gitRemote = (root: string) =>
  new Promise<string | null>((resolve) => {
    execFile("git", ["-C", root, "remote", "get-url", "origin"], { timeout: 2000 }, (error, stdout) => resolve(error ? null : stdout.trim()));
  });

const avatarCacheDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-cache", "morphise", "github-avatars");

/**
 * The icon for a project heading: a folder icon, else (when asked) the public avatar of the `origin` remote's GitHub
 * owner. Folder discovery holds one of four slots; the avatar step runs after the slot is released, so waiting on
 * GitHub never delays another project's folder lookup.
 */
export function createProjectIcon({ remoteOf, avatars }: { remoteOf: (root: string) => Promise<string | null>; avatars: Avatars }) {
  return async (input: IconInput, context: PluginHandlerContext): Promise<{ dataUri: string | null }> => {
    const found = await inSlot(async () => {
      const root = await registeredRoot(input, context);
      return root ? { root, icon: await discover(input, root) } : null;
    });
    if (!found) return { dataUri: null };
    if (found.icon.dataUri || !input.githubAvatar) return found.icon;
    const owner = gitHubOwner((await remoteOf(found.root)) ?? "");
    const bytes = owner ? await avatars.read(owner) : null;
    if (!bytes) return { dataUri: null };
    try { return { dataUri: await rasterize(bytes) }; }
    catch (error) {
      console.warn(`[morphise] github avatar rejected for ${owner}: ${error instanceof Error ? error.message : String(error)}`);
      return { dataUri: null };
    }
  };
}

const avatars = createGitHubAvatars({ cacheDir: avatarCacheDir, fetch: (...args) => globalThis.fetch(...args), now: Date.now });
export const projectIcon = createProjectIcon({ remoteOf: gitRemote, avatars });

/** One owner's avatar as a 64px PNG data URI, or null when GitHub has none or it is not an image. */
export async function avatarDataUri(owner: string, read: Avatars["read"] = (name) => avatars.read(name)): Promise<string | null> {
  const bytes = await read(owner);
  if (!bytes) return null;
  try { return await rasterize(bytes); }
  catch (error) { console.warn(`[morphise] github avatar rejected for ${owner}: ${error instanceof Error ? error.message : String(error)}`); return null; }
}

/**
 * The GitHub owners of a project's repositories, each named once, at most 12: its folder's `origin`, each repository directly inside it,
 * and for an independent project each member its manifest lists (they live elsewhere; the project's own folder holds only the manifest).
 * A member added by path is read from its repository's `origin`; one added by URL from that URL.
 */
export async function projectOwners(root: string, remoteOf: (dir: string) => Promise<string | null> = gitRemote): Promise<string[]> {
  const remotes: (() => Promise<string | null>)[] = [() => remoteOf(root)];
  for (const entry of (await readdir(root, { withFileTypes: true }).catch(() => [])).sort((a, b) => a.name.localeCompare(b.name))) {
    if ((entry.isDirectory() || entry.isSymbolicLink()) && !entry.name.startsWith(".") && await stat(join(root, entry.name, ".git")).then(() => true, () => false)) remotes.push(() => remoteOf(join(root, entry.name)));
  }
  for (const member of await manifestMembers(root)) remotes.push(member.kind === "url" ? async () => member.source : () => remoteOf(member.source));
  const owners: string[] = [];
  for (const remote of remotes) {
    const owner = gitHubOwner((await remote()) ?? "");
    if (owner && !owners.some((known) => known.toLowerCase() === owner.toLowerCase())) owners.push(owner);
    if (owners.length >= 12) break;
  }
  return owners;
}

// The file that makes a folder an independent project's anchor (server/independent-projects.ts).
const INDEPENDENT_MANIFEST = "morphise-project.json";

/** An independent project's members, from the manifest in its folder; none for any other folder or an unreadable manifest. */
async function manifestMembers(root: string): Promise<{ kind: string; source: string }[]> {
  const text = await readFile(join(root, INDEPENDENT_MANIFEST), "utf8").catch(() => null);
  if (text === null) return [];
  try {
    const members = (JSON.parse(text) as { members?: unknown }).members;
    return Array.isArray(members)
      ? members.filter((item): item is { kind: string; source: string } => typeof item?.kind === "string" && typeof item?.source === "string" && (item.kind === "url" || isAbsolute(item.source)))
      : [];
  } catch { return []; }
}

export function registerProjectIcons(server: PluginServerContext): void {
  server.handle(readProjectIcon, projectIcon);
  server.handle(projectGitHubOwners, async (input, context) => {
    const root = await registeredRoot(input, context);
    if (!root) return { owners: [] };
    const owners = await projectOwners(root);
    return { owners: await Promise.all(owners.map(async (owner) => ({ owner, dataUri: await avatarDataUri(owner) }))) };
  });
  server.handle(githubAvatar, async ({ owner }) => ({ dataUri: await avatarDataUri(owner) }));
}
