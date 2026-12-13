import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { MONOCHROME_PROVIDERS, providerIconColor } from "../../provider-icons";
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
    // A monochrome logo takes the theme's text colour, so it reads white like the logo itself; Paseo's inactive tabs would
    // otherwise draw it grey.
    const color = provider ? providerIconColor(provider, MONOCHROME_PROVIDERS.has(provider) ? "var(--colors-foreground, #fff)" : "") : "";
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

/** Owns the directory stream; handle listeners alone do not subscribe to daemon updates. */
export function observeTabProviders(paseo: PluginClientContext["paseo"], changed: () => void) {
  type Directory = Awaited<ReturnType<typeof paseo.agents.list>>;
  const visible = new Set<string>();
  const known = new Map<string, string | null>();
  const revisions = new Map<string, number>();
  let generation = 0;
  let active = false;
  let stopped = false;
  let subscription: Directory["subscription"];
  let unlisten: (() => void) | undefined;
  const report = (error: unknown) => console.warn("[morphise] Could not observe tab providers", error);
  const set = (id: string, provider: string | null) => {
    if (known.get(id) === provider && known.has(id)) return;
    known.set(id, provider);
    changed();
  };
  const refresh = (id: string, owner: number) => {
    const revision = (revisions.get(id) ?? 0) + 1;
    revisions.set(id, revision);
    void paseo.agents.ref(id).refresh().then((value) => {
      if (stopped || generation !== owner || !visible.has(id) || revisions.get(id) !== revision) return;
      set(id, value?.agent.provider ?? null);
    }, (error: unknown) => {
      if (stopped || generation !== owner || !visible.has(id) || revisions.get(id) !== revision) return;
      set(id, null);
      report(error);
    });
  };
  const release = () => {
    generation++;
    active = false;
    unlisten?.();
    unlisten = undefined;
    if (subscription) void subscription.release().catch(report);
    subscription = undefined;
    known.clear();
    revisions.clear();
  };
  const start = () => {
    active = true;
    const owner = ++generation;
    void paseo.agents.list({ subscribe: {}, filter: { includeBackground: true, includeInternal: true } }).then((directory) => {
      const owned = directory.subscription!;
      if (stopped || generation !== owner || visible.size === 0) { void owned.release().catch(report); return; }
      subscription = owned;
      unlisten = owned.subscribe({
        snapshot: () => { for (const id of visible) refresh(id, owner); },
        update: (message) => {
          if (stopped || generation !== owner || message.type !== "agent_update") return;
          const update = message.payload;
          const id = update.kind === "upsert" ? update.agent.id : update.agentId;
          if (!visible.has(id)) return;
          revisions.set(id, (revisions.get(id) ?? 0) + 1);
          set(id, update.kind === "upsert" ? update.agent.provider : null);
        },
        error: (error) => {
          if (stopped || generation !== owner) return;
          for (const id of visible) { revisions.set(id, (revisions.get(id) ?? 0) + 1); set(id, null); }
          report(error);
        },
      });
      for (const id of visible) refresh(id, owner);
    }, (error: unknown) => {
      if (stopped || generation !== owner) return;
      active = false;
      for (const id of visible) set(id, null);
      report(error);
    });
  };
  return {
    providerOf: (id: string) => known.get(id) ?? undefined,
    reconcile(ids: readonly string[]) {
      if (stopped) return;
      const next = new Set(ids);
      for (const id of visible) if (!next.has(id)) { visible.delete(id); known.delete(id); revisions.set(id, (revisions.get(id) ?? 0) + 1); }
      const added = [...next].filter((id) => !visible.has(id));
      for (const id of added) visible.add(id);
      if (visible.size === 0) { if (active) release(); return; }
      if (!active && added.length > 0) start();
      else if (subscription) for (const id of added) refresh(id, generation);
    },
    stop() { stopped = true; visible.clear(); release(); },
  };
}

/** Keeps agent tabs in their provider colours while Morphise runs (web and desktop). */
export function installTabProviderColors(client: PluginClientContext) {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const lookup = observeTabProviders(client.paseo, () => paintTabs(document, lookup.providerOf));
  const sync = () => {
    lookup.reconcile(Array.from(document.querySelectorAll(`[data-testid^="${AGENT_TAB}"]`)).map((tab) => tab.getAttribute("data-testid")!.slice(AGENT_TAB.length)));
    paintTabs(document, lookup.providerOf);
  };
  sync();
  return watchDom({ settled: sync }, () => {
    lookup.stop();
    clearTabColors(document);
  });
}
