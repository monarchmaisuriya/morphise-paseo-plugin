import { LINK_INSTANCE, nextLinkToken } from "./task-link";

// The sidebar's Plus starts a Quick Chat through the Quick Chat screen, which has the model picker and the daemon call. Paseo keeps
// a screen's params in its address, so the token makes the start happen once per tap: only a token from this copy of the plugin,
// and only the first time it is seen.
const used = new Set<string>();

export const quickChatStartParams = (): Record<string, string> => ({ start: nextLinkToken() });

export function claimQuickChatStart(params: Readonly<Record<string, string>>, instance = LINK_INSTANCE, seen: Set<string> = used): boolean {
  const token = params.start;
  if (!token?.startsWith(`${instance}.`) || seen.has(token)) return false;
  seen.add(token);
  return true;
}
