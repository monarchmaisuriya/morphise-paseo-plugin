import type { PluginServerContext } from "@getpaseo/plugin/server";
import { appliesSystemPrompt, type OpenCapabilities } from "./open-capabilities";

// Paseo opens a file an agent names in its reply by turning the name into a path. A path relative to the workspace that is
// not directly under its folder is found by a search that reads at most 20,000 entries (Paseo's directory-suggestions.ts,
// DEFAULT_MAX_ENTRIES_SCANNED). A workspace that holds several repositories and their worktrees has many more, so the file
// is often never reached and the link says "No file found". An absolute path is opened as it is, with no search, so every
// agent is asked to name files by their absolute path.
export const FILE_LINK_PROMPT =
  "When you name a file in a reply (a citation, a file:line reference, or a link), write its absolute path, starting with / (or a drive letter on Windows), not a path relative to the workspace or the repository, so the link always opens: for example /Users/me/project/src/app.ts:42, not src/app.ts:42. Paths inside commands and code blocks are unchanged.";

type OpenRequest = { purpose?: string; background?: boolean; metadata?: Readonly<Record<string, unknown>>; appendSystemPrompt?: string[]; capabilities?: OpenCapabilities };

/** For `agent.open.before`: every agent that writes replies gets the instruction once. History reads and the title helper are left alone. */
export function createFileLinkHook() {
  return async <Request extends OpenRequest>({ request }: { request: Request }): Promise<Request | undefined> => {
    if (request.purpose === "history" || !appliesSystemPrompt(request.capabilities) || request.metadata?.["morphise.titleHelper"] === true) return undefined;
    if (request.appendSystemPrompt?.includes(FILE_LINK_PROMPT)) return undefined;
    return { ...request, appendSystemPrompt: [...(request.appendSystemPrompt ?? []), FILE_LINK_PROMPT] };
  };
}

export function registerFileLinks(server: PluginServerContext) {
  return server.addHook("agent.open.before", createFileLinkHook() as never);
}
