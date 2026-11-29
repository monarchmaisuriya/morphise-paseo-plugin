import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const MAX_BYTES = 256 * 1024;
const FRESH_MS = 7 * 86_400_000;
const FAILURE_MS = 3_600_000;
const AVATAR_HOST = "avatars.githubusercontent.com";

/** The GitHub owner of an `origin` remote, or null for any other host or an invalid owner name. */
export function gitHubOwner(remote: string): string | null {
  const match = /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([^/]+)\/[^/]+$/.exec(remote.trim());
  const owner = match?.[1];
  return owner && OWNER.test(owner) ? owner : null;
}

const isImage = (bytes: Buffer) =>
  (bytes[0] === 0x89 && bytes[1] === 0x50) || (bytes[0] === 0xff && bytes[1] === 0xd8) || bytes.toString("ascii", 0, 3) === "GIF" || (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");

async function limitedBody(response: Response): Promise<Buffer | null> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length > MAX_BYTES ? null : bytes;
}

/**
 * Public GitHub owner avatars, fetched on the daemon and kept on disk for seven days. Only github.com and its avatar
 * host are contacted; any other redirect target is refused. A failure is remembered for an hour so a missing owner
 * is not asked for on every render.
 */
export function createGitHubAvatars({ cacheDir: dir, fetch, now }: { cacheDir: string | (() => string); fetch: typeof globalThis.fetch; now: () => number }) {
  const cacheDirOf = typeof dir === "string" ? () => dir : dir;
  const failedAt = new Map<string, number>();
  const pending = new Map<string, Promise<Buffer | null>>();

  async function download(owner: string): Promise<Buffer | null> {
    const first = await fetch(`https://github.com/${owner}.png?size=64`, { redirect: "manual", signal: AbortSignal.timeout(5000) as RequestInit["signal"] });
    const location = first.status >= 300 && first.status < 400 ? first.headers.get("location") : null;
    if (!location) throw new Error(`GitHub answered HTTP ${first.status}`);
    const target = new URL(location);
    if (target.protocol !== "https:" || target.hostname !== AVATAR_HOST) throw new Error(`GitHub redirected to ${target.hostname}, not ${AVATAR_HOST}`);
    const second = await fetch(target.href, { redirect: "error", signal: AbortSignal.timeout(5000) as RequestInit["signal"] });
    if (!second.ok) throw new Error(`Avatar host answered HTTP ${second.status}`);
    const bytes = await limitedBody(second);
    if (!bytes || !isImage(bytes)) throw new Error("The avatar was not an image under 256 KiB");
    return bytes;
  }

  async function load(owner: string): Promise<Buffer | null> {
    const cacheDir = cacheDirOf();
    const file = join(cacheDir, `${owner}.png`);
    try {
      const info = await stat(file);
      if (now() - info.mtimeMs < FRESH_MS) return await readFile(file);
    } catch {
      // Not cached yet.
    }
    const failed = failedAt.get(owner);
    if (failed !== undefined && now() - failed < FAILURE_MS) return null;
    try {
      const bytes = await download(owner);
      if (!bytes) return null;
      await mkdir(cacheDir, { recursive: true });
      // A crash mid-write must not leave a truncated image that later reads serve as fresh.
      const partial = `${file}.${process.pid}.partial`;
      await writeFile(partial, bytes);
      await rename(partial, file);
      failedAt.delete(owner);
      console.log(`[morphise] github avatar fetched for ${owner}`);
      return bytes;
    } catch (error) {
      failedAt.set(owner, now());
      console.warn(`[morphise] github avatar unavailable for ${owner}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  return {
    read(owner: string): Promise<Buffer | null> {
      if (!OWNER.test(owner)) return Promise.resolve(null);
      const running = pending.get(owner);
      if (running) return running;
      const next = load(owner).finally(() => pending.delete(owner));
      pending.set(owner, next);
      return next;
    },
  };
}
