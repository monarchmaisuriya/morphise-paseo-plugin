import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** The panel Morphise opens a page through: Paseo gives `openBrowser` to panels and screens only, not to commands. */
export const BROWSER_LAUNCH_PANEL = "browser-launch";
export const RECENT_PAGES_LIMIT = 50;

/** An absolute http(s) URL, the only kind Paseo's browser opens; a bare host such as localhost:3000 gets http://. */
export function browserUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d+(\/|$)/.test(text) ? text : `http://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

const recentPage = z.object({ url: z.string().max(4096), title: z.string().max(300), openedAt: z.number(), workspaceId: z.string().max(512) });
export type RecentPage = z.infer<typeof recentPage>;

/** Pages Morphise opened in the workspace browser on this device. Pages reached inside a browser tab are Paseo's and not listed. */
export const recentPagesSettings = defineSettings({ id: "workspace-browser-recent", scope: "device", version: 1, schema: z.object({ pages: z.array(recentPage).max(RECENT_PAGES_LIMIT).default([]) }) });

/** Newest first, one entry per URL, at most `RECENT_PAGES_LIMIT`. */
export function rememberPage(pages: readonly RecentPage[], page: RecentPage): RecentPage[] {
  return [page, ...pages.filter((item) => item.url !== page.url)].slice(0, RECENT_PAGES_LIMIT);
}

/** Whether new agents are asked to check interface changes in the workspace browser. Off by default. */
export const browserCheckSettings = defineSettings({ id: "workspace-browser-agents", scope: "host", version: 1, schema: z.object({ askAgentsToCheck: z.boolean().default(false) }) });

export const BROWSER_CHECK_PROMPT = "When you change a user interface and Paseo's browser tools are available, open the page in the workspace browser and check the change before saying it is done. Say what you checked.";
