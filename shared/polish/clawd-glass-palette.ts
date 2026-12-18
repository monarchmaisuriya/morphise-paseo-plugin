// Ported from Clawd Glass (CtriXin/paseo-clawd-glass v1.1.0, MIT, see NOTICE.md): client/palette.ts, unchanged
// Exact palettes converted from t3-clawd-modi-glass.json (OKLCH -> sRGB hex).
// Sidebar hex values are unique so @container style(--colors-surface-sidebar: ...)
// activates Clawd Glass CSS only when one of these two themes is selected.

export const clawdLightPalette = {
  background: "#faf9f5",
  foreground: "#141413",
  raised: "#ffffff",
  control: "#f0eee6",
  border: "#e5e3da",
  accent: "#c96442",
  mutedForeground: "#73726c",
  ring: "#c96442",
  sidebar: "#f5f4ed",
  sidebarHover: "#edebe3",
  sidebarSelected: "#e8e6dc",
  surface3: "#f0eee6",
  surface4: "#e8e6dc",
  foregroundExtraMuted: "#87867f",
};

export const clawdDarkPalette = {
  background: "#191919",
  foreground: "#efeff0",
  raised: "#2a2a2a",
  control: "#262626",
  border: "#2e2e2e",
  accent: "#d97757",
  mutedForeground: "#9fa0a0",
  ring: "#d97757",
  sidebar: "#1f1e1d",
  sidebarHover: "#272625",
  sidebarSelected: "#2f2e2d",
  surface3: "#282828",
  surface4: "#303030",
  foregroundExtraMuted: "#8e8f8f",
};
