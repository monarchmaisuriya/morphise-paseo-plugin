// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/host.tsx
import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { islandGap, islandSettings, type IslandValues } from "../../shared/islands/settings";
import { islandSeaFor } from "./themes";
import { setIslands } from "./web";

/**
 * Draws the floating layout from the device settings and the active theme. The sidebar uses it, and so does the settings page:
 * while Settings fills the window the sidebar may not be there, and a new spacing should show at once.
 */
export function useIslandLayout(theme: PluginSurfaceProps["theme"]): IslandValues | null {
  const stored = useSettings(islandSettings);
  const values = stored.status === "ready" ? stored.values : null;
  const { surface0, surface1, surface2, border } = theme.colors;
  const layout = values?.layout, gap = values ? islandGap(values) : undefined;
  useEffect(() => {
    // Until the settings load, the layout restored from the last start stays (restoreIslandsFromCache).
    if (layout === undefined || gap === undefined) return;
    setIslands(layout, gap, { sea: islandSeaFor(surface0, surface2) ?? surface2 ?? surface1, surface: surface0, border });
  }, [layout, gap, surface0, surface1, surface2, border]);
  return values;
}
