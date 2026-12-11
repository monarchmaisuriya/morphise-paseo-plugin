import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readSiteIcon } from "../shared/link-icons";
import { createFailureMemory } from "./failure-memory";

const MAX_PAGE_BYTES = 512 * 1024;
const MAX_ICON_BYTES = 256 * 1024;
const FRESH_MS = 7 * 86_400_000;
const FAILURE_MS = 3_600_000;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 5;

export type SiteIcon = { bytes: Buffer; type: "image/png" | "image/x-icon" | "image/jpeg" | "image/gif" | "image/webp" | "image/svg+xml" };
const EXTENSION: Record<SiteIcon["type"], string> = { "image/png": "png", "image/x-icon": "ico", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" };

/**
 * A public web host, lowercased, or null. Local names, single-label names and private, loopback or link-local addresses are
 * refused, so a link in a reply can never make the daemon contact something on the user's own network.
 */
export function siteHost(value: string): string | null {
  const host = value.trim().toLowerCase();
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host) || !host.includes(".")) return null;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan")) return null;
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number) as [number, number];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null;
  }
  return host;
}

/** Icon addresses a page names in <link rel="icon" | "shortcut icon" | "apple-touch-icon">, resolved against the page, those nearest 32px first (the mark is drawn at text size). */
export function iconLinksIn(html: string, base: string): string[] {
  const found: { href: string; size: number }[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = /\brel\s*=\s*["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    if (!/(^|\s)(icon|shortcut icon|apple-touch-icon)(\s|$)/.test(rel)) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const value = href?.[1] ?? href?.[2] ?? href?.[3];
    if (!value) continue;
    let url: URL;
    try { url = new URL(value, base); } catch { continue; }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const size = Number(/\bsizes\s*=\s*["']?(\d+)/i.exec(tag)?.[1] ?? (rel.includes("apple-touch-icon") ? 180 : 16));
    found.push({ href: url.href, size });
  }
  return [...new Set(found.sort((a, b) => Math.abs(a.size - 32) - Math.abs(b.size - 32)).map((item) => item.href))];
}

function imageType(bytes: Buffer): SiteIcon["type"] | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) return "image/x-icon";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.toString("ascii", 0, 3) === "GIF") return "image/gif";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  const head = bytes.toString("utf8", 0, Math.min(bytes.length, 1024)).replace(/^\uFEFF/, "").trimStart();
  // An SVG that could run anything (scripts, handlers, external references) is refused rather than cleaned.
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head) && !/<script|\bon[a-z]+\s*=|javascript:|<foreignObject|xlink:href\s*=\s*["']?https?:/i.test(bytes.toString("utf8"))) return "image/svg+xml";
  return null;
}

async function limitedBody(response: Response, max: number): Promise<Buffer | null> {
  if (Number(response.headers.get("content-length") ?? 0) > max) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length > max ? null : bytes;
}

/**
 * Website icons for the marks before links, fetched on the daemon and kept on disk for a week. For a host it reads the home page's icon
 * links, then falls back to /favicon.ico; only http(s) on public hosts is contacted, every body is size-limited, and only real images are
 * kept. A failure is remembered for an hour so a site without an icon is not asked again on every reply.
 */
export function createSiteIcons({ cacheDir: dir, fetch, now }: { cacheDir: string | (() => string); fetch: typeof globalThis.fetch; now: () => number }) {
  const cacheDirOf = typeof dir === "string" ? () => dir : dir;
  const failures = createFailureMemory(now, FAILURE_MS);
  const pending = new Map<string, Promise<SiteIcon | null>>();
  // Redirects are followed by hand: each hop's host is checked before it is requested, so a public page that redirects to a
  // private or local address never makes the daemon contact it. A chain longer than MAX_REDIRECTS is refused.
  const isPublic = (url: string) => { try { const parsed = new URL(url); return (parsed.protocol === "https:" || parsed.protocol === "http:") && siteHost(parsed.hostname) !== null; } catch { return false; } };
  async function get(start: string): Promise<{ response: Response; url: string }> {
    const signal = AbortSignal.timeout(TIMEOUT_MS) as RequestInit["signal"];
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublic(url)) throw new Error("Refused a non-public host");
      const response = await fetch(url, { redirect: "manual", signal, headers: { Accept: "text/html,image/*;q=0.9,*/*;q=0.5", "User-Agent": "Mozilla/5.0 (Morphise link icons)" } });
      const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
      if (!location) return { response, url };
      url = new URL(location, url).href;
    }
    throw new Error("Too many redirects");
  }

  async function iconAt(url: string): Promise<SiteIcon | null> {
    try {
      const { response } = await get(url);
      if (!response.ok) return null;
      const bytes = await limitedBody(response, MAX_ICON_BYTES);
      const type = bytes && bytes.length > 0 ? imageType(bytes) : null;
      return bytes && type ? { bytes, type } : null;
    } catch { return null; }
  }

  async function download(host: string): Promise<SiteIcon | null> {
    const home = `https://${host}/`;
    let candidates: string[] = [];
    try {
      const { response: page, url: landed } = await get(home);
      if (page.ok && /html/i.test(page.headers.get("content-type") ?? "")) {
        const body = await limitedBody(page, MAX_PAGE_BYTES);
        if (body) candidates = iconLinksIn(body.toString("utf8"), landed);
      }
    } catch {
      // No page: the default location may still answer.
    }
    for (const url of [...candidates.slice(0, 3), `https://${host}/favicon.ico`]) {
      try { if (siteHost(new URL(url).hostname) === null) continue; } catch { continue; }
      const icon = await iconAt(url);
      if (icon) return icon;
    }
    return null;
  }

  async function cached(host: string): Promise<SiteIcon | null> {
    const folder = cacheDirOf();
    const names = await readdir(folder).catch(() => [] as string[]);
    const name = names.find((entry) => entry.startsWith(`${host}.`) && Object.values(EXTENSION).includes(entry.slice(host.length + 1)));
    if (!name) return null;
    const file = join(folder, name);
    const info = await stat(file).catch(() => null);
    if (!info || now() - info.mtimeMs >= FRESH_MS) return null;
    const bytes = await readFile(file);
    const type = imageType(bytes);
    return type ? { bytes, type } : null;
  }

  async function load(host: string): Promise<SiteIcon | null> {
    const hit = await cached(host);
    if (hit) return hit;
    if (failures.recent(host)) return null;
    const icon = await download(host);
    if (!icon) {
      failures.note(host);
      return null;
    }
    failures.clear(host);
    const folder = cacheDirOf();
    await mkdir(folder, { recursive: true });
    const file = join(folder, `${host}.${EXTENSION[icon.type]}`);
    // A crash mid-write must not leave a truncated image that later reads serve as fresh.
    const partial = `${file}.${process.pid}.partial`;
    await writeFile(partial, icon.bytes);
    await rename(partial, file);
    return icon;
  }

  return {
    read(value: string): Promise<SiteIcon | null> {
      const host = siteHost(value);
      if (!host) return Promise.resolve(null);
      const running = pending.get(host);
      if (running) return running;
      const next = load(host).catch(() => null).finally(() => pending.delete(host));
      pending.set(host, next);
      return next;
    },
  };
}

const siteIconDir = () => join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-cache", "morphise", "site-icons");

/** Serves website icons to the app for the marks before links. */
export function registerSiteIcons(server: PluginServerContext) {
  const icons = createSiteIcons({ cacheDir: siteIconDir, fetch: (...args) => globalThis.fetch(...args), now: Date.now });
  server.handle(readSiteIcon, async ({ host }) => {
    const icon = await icons.read(host);
    return { dataUri: icon ? `data:${icon.type};base64,${icon.bytes.toString("base64")}` : null };
  });
}
