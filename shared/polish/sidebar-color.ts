import { THEME_CATALOG_ID } from "./theme";

// An explicit sidebar colour belongs to the selected profile theme, not the optional message restyle.
export function selectedSidebarColor(theme: { sidebar?: string } | undefined, selectedThemeId: string | undefined): { sidebar: string } | undefined {
  return theme && selectedThemeId === THEME_CATALOG_ID ? { sidebar: theme.sidebar ?? "" } : undefined;
}
