import type { PluginTheme } from "@getpaseo/plugin";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { LOADERS, type Loader, type Prefs } from "../../../shared/polish/prefs";
import { t, type MessageKey } from "../../polish/i18n";
import { LOADER_PREVIEW_CSS } from "../../polish/web/restyle-css";
import { applyStyleSheet } from "../../web";
import { loaderTint } from "./helpers";
import { LoaderTile } from "./web/loader-tile";
import { contrast } from "../../../shared/polish/theme";

export function LoaderGallery({ theme, prefs, onChoose }: { theme: PluginTheme; prefs: Prefs; onChoose(loader: Loader): void }) {
  useEffect(() => applyStyleSheet(LOADER_PREVIEW_CSS), []);
  const white = prefs.loaderColor === "white";
  const background = white && contrast("#ffffff", theme.colors.foreground) > contrast("#ffffff", theme.colors.surface1) ? theme.colors.foreground : theme.colors.surface1;
  return <View accessibilityLabel="Loader style gallery" style={{ padding: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
    {LOADERS.map((loader) => <Pressable key={loader} accessibilityRole="button" accessibilityLabel={`${t(`prefs.loader.${loader}` as MessageKey)} loader preview`} aria-pressed={prefs.loader === loader} onPress={() => onChoose(loader)} style={{ minWidth: 104, minHeight: 76, padding: 12, gap: 10, alignItems: "center", justifyContent: "center", borderWidth: prefs.loader === loader ? 2 : 1, borderColor: prefs.loader === loader ? theme.colors.accent : theme.colors.border, borderRadius: 8, backgroundColor: background }}>
      {LoaderTile ? <LoaderTile loader={loader} size={prefs.loaderSize} tint={prefs.loaderCustomColor || loaderTint(prefs.loaderColor, theme.colors)} speed={prefs.loaderSpeed} direction={prefs.loaderDirection} weight={prefs.loaderWeight} /> : <Text style={{ color: theme.colors.foregroundMuted }}>Animation on desktop/web</Text>}
      <Text style={{ color: white ? "#ffffff" : theme.colors.foreground, fontSize: 12 }}>{t(`prefs.loader.${loader}` as MessageKey)}</Text>
    </Pressable>)}
  </View>;
}
