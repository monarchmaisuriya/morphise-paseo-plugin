import { currentPrefs, subscribePrefs } from "../prefs";
import { applyStyleSheet } from "../../web";
import { watchDom, within, type DomElement, type WebDocument } from "./dom";
import { LOADER_CSS } from "./restyle-css";

declare const document: WebDocument;
const BOX = '[data-testid="turn-working-indicator"] > div > div:first-child > div > div';
// A busy mark in the composer's track pills (background work, sub-agents, heartbeats: Paseo's composer/tracks.tsx draws
// StatusRing or StatusWaitingRing in a ringMark box). It takes the working indicator's loader, drawn in the muted text colour.
const TRACK_RING = '[data-testid$="-segment-0"] > div:first-child:has(> :is([data-testid="status-ring"], [data-testid="status-waiting-ring"]))';

export function installLoaders() {
  const boxes = new Set<DomElement>();
  const clearStyle = applyStyleSheet(LOADER_CSS);
  const tag = (roots: DomElement[]) => {
    for (const box of [...within(roots, BOX), ...within(roots, TRACK_RING)]) {
      const part = box.matches(TRACK_RING) ? "track-loader" : "loader";
      if (box.getAttribute("data-cp-part") !== part) box.setAttribute("data-cp-part", part);
      boxes.add(box);
      if (box.querySelector(":scope > [data-cp-loader]")) continue;
      const overlay = document.createElement("span");
      overlay.setAttribute("data-cp-loader", "");
      overlay.innerHTML = "<i></i>".repeat(9);
      box.insertAdjacentElement("beforeend", overlay);
    }
  };
  const sync = () => {
    const p = currentPrefs(), root = document.documentElement;
    const choices = { loader: p.loader === "dots" ? "" : p.loader, "loader-size": p.loaderSize === "s" ? "" : p.loaderSize, "loader-speed": p.loaderSpeed, "loader-direction": p.loaderDirection, "loader-weight": p.loaderWeight, "loader-color": p.loaderColor === "paseo" ? "" : p.loaderColor, "loader-custom": p.loaderCustomColor };
    for (const [key, value] of Object.entries(choices)) value ? root.setAttribute(`data-cp-rt-${key}`, value) : root.removeAttribute(`data-cp-rt-${key}`);
    if (p.loaderCustomColor) root.style.setProperty("--cp-loader-custom", p.loaderCustomColor);
    else root.style.removeProperty("--cp-loader-custom");
  };
  sync();
  const unlisten = subscribePrefs(sync);
  const stop = watchDom({ added: tag, removed: () => { for (const box of boxes) if (!box.isConnected) boxes.delete(box); } }, () => {});
  return () => {
    unlisten(); stop(); clearStyle();
    for (const box of boxes) { box.querySelector(":scope > [data-cp-loader]")?.remove(); box.removeAttribute("data-cp-part"); }
    for (const key of ["loader", "loader-size", "loader-speed", "loader-direction", "loader-weight", "loader-color", "loader-custom"]) document.documentElement.removeAttribute(`data-cp-rt-${key}`);
    document.documentElement.style.removeProperty("--cp-loader-custom");
  };
}
