import { openExternalUrl } from "@getpaseo/plugin/client";
import { browserUrl } from "../shared/workspace-browser";
import { currentPrefs } from "./polish/prefs";

type Opener = (workspaceId: string, url: string, title: string) => void;

// Set once at start-up from `workspaceBrowserOpener`; absent where Paseo has no workspace browser (web, phones).
let workspaceBrowser: Opener | undefined;
// The workspace on screen, for links opened from surfaces that do not belong to one (task cards, the Activity tab). Morphise's sidebar
// reports it on the plugin's own host; another host's workspace is not one this host's browser opener knows.
let currentWorkspace: () => string | null = () => null;
let shownWorkspace: string | null = null;

export function setLinkOpener(opener: Opener | undefined, workspace: () => string | null = () => shownWorkspace) {
  workspaceBrowser = opener;
  currentWorkspace = workspace;
}

export function noteShownWorkspace(workspaceId: string | null) {
  shownWorkspace = workspaceId;
}

/**
 * Opens a link the way Settings › Chat › Links chooses: a web address goes to the workspace browser on Paseo's desktop app (the default),
 * otherwise, and for any other kind of address, to the system browser. `workspaceId` names the workspace the link belongs to; without one
 * the workspace on screen is used, and with none at all the system browser opens it.
 */
export async function openLink(url: string, options: { workspaceId?: string | null; title?: string } = {}) {
  const web = browserUrl(url) !== null && /^https?:/i.test(url.trim());
  const workspaceId = options.workspaceId ?? currentWorkspace();
  if (web && workspaceBrowser && workspaceId && currentPrefs().linkTarget === "paseo") {
    workspaceBrowser(workspaceId, url, options.title ?? "");
    return;
  }
  await openExternalUrl(url);
}
