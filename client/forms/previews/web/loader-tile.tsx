// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): client/dashboard/prefs-editor.tsx (LoaderTile)
// One working indicator running for real: the restyle's loader CSS (client/polish/web/restyle-css.ts, LOADERS) scoped to
// this tile by data-cp-tile, so it shows the unsaved choice. It animates only while the restyle stylesheet is on the page.
import { createElement } from "react";
import { Platform } from "react-native";
import type { Loader, Prefs } from "../../../../shared/polish/prefs";

// The restyle scales Paseo's 14px indicator box by these (restyle-css.ts, data-cp-rt-loader-size).
const SCALE: Record<Prefs["loaderSize"], number> = { s: 1, m: 1.15, l: 1.3 };
const DURATION: Record<Loader, string> = { dots: "0.8s", sparkle: "1.2s", spokes: "0.9s", dotring: "1s", orb: "2s", matrix: "1.4s", snake: "1.35s", ring: "0.9s", dualring: "0.9s", bars: "0.9s", pulse: "1.2s", bounce: "0.9s", centerring: "1s", arc: "0.9s" };

function Tile({ loader, size, tint, speed = "normal", direction = "normal", weight = "regular" }: { loader: Loader; size: Prefs["loaderSize"]; tint: string; speed?: Prefs["loaderSpeed"]; direction?: Prefs["loaderDirection"]; weight?: Prefs["loaderWeight"] }) {
  // The loaders draw in --cp-loader-color (which the page's saved choice also sets on <html>), else
  // --cp-fg, and sparkle and orb in --cp-accent; all take the colour being picked here.
  const box = { position: "relative", width: 14, height: 14, flexShrink: 0, transform: `scale(${SCALE[size]})`, "--cp-loader-color": tint, "--cp-fg": tint, "--cp-accent": tint, "--cp-mono": "ui-monospace, Menlo, monospace", "--cp-loader-duration": speed === "slow" ? "1.8s" : speed === "fast" ? "0.45s" : DURATION[loader], "--cp-loader-direction": direction, "--cp-loader-stroke": weight === "thin" ? "1px" : weight === "bold" ? "3px" : "1.5px" };
  if (loader === "dots") {
    const dot = 10 / 3;
    return createElement(
      "div",
      { "data-cp-dots": "", "data-morphise-preview": "", "data-cp-loader-speed": speed, style: { ...box, display: "flex", alignItems: "center", justifyContent: "center" } },
      createElement(
        "div",
        { style: { position: "relative", width: dot * 2 + 2, height: 14 } },
        [0, 1, 2, 3, 4, 5].map((i) => createElement("div", { key: i, style: { position: "absolute", left: (i % 2) * (dot + 2), top: Math.floor(i / 2) * (dot + 2), width: dot, height: dot, borderRadius: "50%", background: tint, opacity: 0.6 } })),
      ),
    );
  }
  return createElement("div", { style: box, "data-cp-loader-speed": speed }, createElement("div", { "data-cp-loader": "", "data-cp-tile": loader }, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => createElement("i", { key: i }))));
}

export const LoaderTile = Platform.OS === "web" ? Tile : null;
