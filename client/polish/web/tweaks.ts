// Adapts appearance behavior from hooweiwei/tweaks (MIT; see NOTICE.md).
import { applyStyleSheet } from "../../web";
import { COMPOSER_FIELD, COMPOSER_ROOT as ROOT } from "./composer-field";
import { currentPrefs, subscribePrefs } from "../prefs";
import type { Prefs } from "../../../shared/polish/prefs";
import { terminalPaddingValue } from "../../../shared/polish/prefs";

type TerminalOptions = { lineHeight: number; fontFamily: string; fontWeight: string | number };
type Terminal = { element?: { isConnected: boolean }; options: TerminalOptions };
declare const window: { __paseoTerminal?: Terminal; dispatchEvent(event: unknown): void; Event: new (type: string) => unknown };

const COMPOSER = `${ROOT} :is([data-cp-part="composer"], div:has(> :nth-last-child(2) ${COMPOSER_FIELD}):has(> :last-child :is(button,[role="button"])))`;

export function tweaksCss(p: NonNullable<Prefs["tweaks"]>): string {
  const padding = terminalPaddingValue.safeParse(p.terminalPadding);
  const auto = "color-mix(in srgb, var(--colors-surface1) 91%, var(--colors-foreground))";
  const fill = (value: string | undefined) => value && /^#[a-f0-9]{6}$/i.test(value) ? value : auto;
  return [
    p.composerContrast ? `${ROOT}{--morphise-composer-fill:${fill(p.composerDarkFill)}} :root:is(.light,.pluginLight) ${ROOT}{--morphise-composer-fill:${fill(p.composerLightFill)}} ${COMPOSER}{background-color:var(--morphise-composer-fill)!important} ${ROOT} [data-testid="context-window-meter"] svg circle:first-of-type:not([stroke-dasharray]){stroke:color-mix(in srgb,var(--morphise-composer-fill) 76%,var(--colors-foreground))!important}` : "",
    p.roundedSurfaces ? `@supports (corner-shape:squircle){:is([role="dialog"],[role="menu"],${COMPOSER}){border-radius:24px!important;corner-shape:squircle}}` : "",
    p.quietBorders ? `${COMPOSER}:not(:focus-within,[aria-invalid="true"]),[data-testid="workspace-tabs-row"],[data-testid="sidebar-nav-separator"]{border-color:transparent!important}` : "",
    padding.success ? `.xterm{padding:${padding.data}px!important;box-sizing:border-box}` : "",
  ].filter(Boolean).join("\n");
}

/** Paseo exposes only its most recently mounted xterm. Keep only the options we changed. */
export function installTweaks() {
  let remove = () => {};
  let css = "";
  const changed = new Map<Terminal, { original: TerminalOptions; applied: TerminalOptions }>();
  function refresh(dispose = false) {
    const prefs = dispose ? {} : currentPrefs().tweaks ?? {};
    const next = tweaksCss(prefs);
    let resize = next !== css && (next.includes(".xterm") || css.includes(".xterm"));
    if (next !== css) { remove(); css = next; remove = next ? applyStyleSheet(next) : () => {}; }
    const terminal = window.__paseoTerminal;
    const enabled = !!(prefs.terminalFont || prefs.terminalLineHeight || prefs.terminalWeight);
    if (enabled && terminal?.element?.isConnected && !changed.has(terminal)) {
      const { lineHeight, fontFamily, fontWeight } = terminal.options;
      const snapshot = { lineHeight, fontFamily, fontWeight };
      changed.set(terminal, { original: { ...snapshot }, applied: { ...snapshot } });
    }
    for (const [term, { original, applied }] of changed) {
      if (!term.element?.isConnected) { changed.delete(term); continue; }
      function apply<K extends keyof TerminalOptions>(key: K, value: (previous: TerminalOptions[K]) => TerminalOptions[K]) {
        if (term.options[key] !== applied[key]) original[key] = term.options[key];
        const next = value(original[key]);
        if (term.options[key] !== next) { term.options[key] = next; resize = true; }
        applied[key] = next;
      }
      apply("fontFamily", (previous) => prefs.terminalFont === "maple" ? `"JetBrains Maple Mono", ${previous}` : prefs.terminalFont === "system" ? "ui-monospace, monospace" : previous);
      apply("lineHeight", (previous) => prefs.terminalLineHeight ? Number(prefs.terminalLineHeight) : previous);
      apply("fontWeight", (previous) => prefs.terminalWeight ? Number(prefs.terminalWeight) : previous);
      if (!enabled) changed.delete(term);
    }
    if (resize) window.dispatchEvent(new window.Event("resize"));
  }
  refresh();
  const stop = subscribePrefs(() => refresh());
  const timer = setInterval(() => { if (changed.size || currentPrefs().tweaks?.terminalFont || currentPrefs().tweaks?.terminalLineHeight || currentPrefs().tweaks?.terminalWeight) refresh(); }, 400);
  return () => { clearInterval(timer); stop(); refresh(true); };
}
