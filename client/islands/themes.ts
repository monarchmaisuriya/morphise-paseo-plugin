// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/themes.ts
import type { PluginThemeContribution } from "@getpaseo/plugin";
import type { PluginClientContext } from "@getpaseo/plugin/client";

/**
 * Two calm, near-neutral themes made for the island layout. Each also has its own sea (the
 * color between the islands), deeper than the islands, so they read as lifted. Themes cannot carry
 * extra colors, so the island layer recognizes them by their surface colors (see `islandSeaFor`).
 */
interface IslandTheme extends PluginThemeContribution {
  sea: string;
}

const NIGHT: IslandTheme = {
  id: "lagoon-night",
  name: "Floating Islands · Night",
  appearance: "dark",
  sea: "#0c0d10",
  colors: {
    background: "#17191e",
    foreground: "#e6e8eb",
    raised: "#1f2228",
    control: "#262a31",
    border: "#2a2e35",
    accent: "#7cb0ec",
    mutedForeground: "#9aa1ab",
    ring: "#4a5260",
    sidebar: "#17191e",
    sidebarHover: "#21242a",
    sidebarSelected: "#2a2e36",
    surface3: "#2e333b",
    surface4: "#3a4049",
    foregroundExtraMuted: "#6b727c",
  },
};

const DAY: IslandTheme = {
  id: "sandbar",
  name: "Floating Islands · Day",
  appearance: "light",
  sea: "#e6e9ee",
  colors: {
    background: "#ffffff",
    foreground: "#1b1f24",
    raised: "#f6f7f9",
    control: "#eef0f3",
    border: "#e3e6ea",
    accent: "#2f6fde",
    mutedForeground: "#5c6570",
    ring: "#9bb7ea",
    sidebar: "#ffffff",
    sidebarHover: "#f3f4f6",
    sidebarSelected: "#eaedf1",
    surface3: "#e4e7eb",
    surface4: "#d6dae0",
    foregroundExtraMuted: "#8b939d",
  },
};

const THEMES = [NIGHT, DAY];

/** The sea of one of these themes, matched on its surfaces; null for any other theme. */
export function islandSeaFor(surface0: string, surface2: string | undefined): string | null {
  const s0 = surface0.toLowerCase();
  const s2 = surface2?.toLowerCase();
  const match = THEMES.find((t) => t.colors.background === s0 && t.colors.control === s2);
  return match?.sea ?? null;
}

/**
 * Selectable under Settings → Appearance while the floating layout is on. Kept outside the sidebar, so a theme in use does not
 * go away when the sidebar is closed.
 */
export function createThemeSwitch(client: PluginClientContext) {
  let removers: (() => unknown)[] = [];
  const set = (on: boolean) => {
    if (on === removers.length > 0) return;
    if (on) removers = THEMES.map(({ sea: _sea, ...theme }) => client.addTheme(theme));
    else {
      for (const remove of removers) void remove();
      removers = [];
    }
  };
  return { set };
}
export type ThemeSwitch = ReturnType<typeof createThemeSwitch>;
