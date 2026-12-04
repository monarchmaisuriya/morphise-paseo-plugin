import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { providerIconColor } from "../../provider-icons";
import { watchDom, type DomElement, type WebDocument } from "./dom";

declare const document: WebDocument;

// Paseo's desktop tab strip draws an agent tab as `workspace-tab-agent_<agentId>` (workspace-desktop-tabs-row.tsx and
// workspace-tabs/identity.ts). Its first SVG is the provider icon: StatusIcon renders it before the status ring, dot and
// alert, which keep their own colours. WorkspaceTabIcon passes one neutral theme colour, which a built-in icon
// (ClaudeIcon and the rest) writes as the SVG's fill attribute, and a provider's own snapshot icon (SvgIcon) as its color
// attribute over currentColor paths. So both fill and color are set, inline and important, to beat either attribute.
const AGENT_TAB = "workspace-tab-agent_";
export const TAB_MARK = "data-morphise-tab-provider";
const PAINTED = ["color", "fill"] as const;

// The parts of the DOM this reads and writes, so it can be tested without a browser.
interface Glyph {
  style: Pick<DomElement["style"], "setProperty" | "removeProperty">;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface Tab {
  getAttribute(name: string): string | null;
  querySelector(selector: string): Glyph | null;
}
interface Root {
  querySelectorAll(selector: string): ArrayLike<Tab & Glyph>;
}

/** Colours each agent tab's provider icon under `root`; a tab whose agent or provider has no colour gets Paseo's back. */
export function paintTabs(root: Root, providerOf: (agentId: string) => string | undefined) {
  const painted = new Set<Glyph>();
  for (const tab of Array.from(root.querySelectorAll(`[data-testid^="${AGENT_TAB}"]`))) {
    const agentId = tab.getAttribute("data-testid")!.slice(AGENT_TAB.length);
    const provider = providerOf(agentId);
    const color = provider ? providerIconColor(provider, "") : "";
    const glyph = tab.querySelector("svg");
    if (!glyph || !color) continue;
    // The mark holds the colour as written: the browser reads an inline colour back as rgb(), never as the hex given.
    if (glyph.getAttribute(TAB_MARK) !== color) {
      for (const property of PAINTED) glyph.style.setProperty(property, color, "important");
      glyph.setAttribute(TAB_MARK, color);
    }
    painted.add(glyph);
  }
  for (const glyph of Array.from(root.querySelectorAll(`[${TAB_MARK}]`))) if (!painted.has(glyph)) unpaint(glyph);
}

const unpaint = (glyph: Glyph) => {
  for (const property of PAINTED) glyph.style.removeProperty(property);
  glyph.removeAttribute(TAB_MARK);
};

/** Gives every tab icon Morphise coloured its own colour back. */
export function clearTabColors(root: Root) {
  for (const glyph of Array.from(root.querySelectorAll(`[${TAB_MARK}]`))) unpaint(glyph);
}

/**
 * The provider of each agent asked for, read once from Paseo when a tab for it first appears: only the agents open as tabs,
 * background and internal ones included, rather than the whole agent list. An agent's provider doesn't change. A failed read
 * is forgotten so the next appearance asks again; a read that lands after `stop` is dropped.
 */
export function providerLookup(read: (agentId: string) => Promise<string | null>, changed: () => void) {
  const known = new Map<string, string | null>();
  const asking = new Set<string>();
  let stopped = false;
  return {
    providerOf(agentId: string) {
      if (known.has(agentId)) return known.get(agentId) ?? undefined;
      if (!asking.has(agentId)) {
        asking.add(agentId);
        read(agentId).then(
          (provider) => { asking.delete(agentId); if (stopped) return; known.set(agentId, provider); if (provider) changed(); },
          (error: unknown) => { asking.delete(agentId); if (!stopped) console.warn(`[morphise] Could not read agent ${agentId}'s provider for its tab colour`, error); },
        );
      }
      return undefined;
    },
    stop() { stopped = true; },
  };
}

/** Keeps agent tabs in their provider colours while Morphise runs (web and desktop). */
export function installTabProviderColors(client: PluginClientContext) {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const read = async (agentId: string) => {
    const handle = client.paseo.agents.ref(agentId);
    const snapshot = handle.current() ?? (await handle.refresh())?.agent ?? null;
    return typeof snapshot?.provider === "string" ? snapshot.provider : null;
  };
  const lookup = providerLookup(read, () => sync());
  const sync = () => paintTabs(document, lookup.providerOf);
  sync();
  return watchDom({ settled: sync }, () => {
    lookup.stop();
    clearTabColors(document);
  });
}
