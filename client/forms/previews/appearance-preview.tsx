import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import { profileSettings } from "../../../shared/document";
import { polishPrefs } from "../../../shared/polish/prefs";
import type { DraftStore } from "../../draft";
import { useValue } from "../../profile-store";
import { isDark, mix } from "../../polish/web/color";
import { SettingsSection } from "../../settings-section";
import { Icon, useTokens } from "../../ui/kit";

export function AppearancePreview({ theme, compact, drafts }: { theme: PluginSurfaceProps["theme"]; compact: boolean; drafts: DraftStore }) {
  const settings = useSettings(profileSettings);
  useValue(drafts);
  const t = useTokens(theme, compact);
  if (settings.status !== "ready") return null;
  const saved = { document: settings.values, revision: settings.revision };
  const profile = drafts.working(saved).layouts[drafts.editingIndex(saved)]?.profile;
  const prefs = polishPrefs(profile?.chat);
  const tweaks = prefs.tweaks;
  const customFill = isDark(t.c.surface0) ? tweaks?.composerDarkFill : tweaks?.composerLightFill;
  const fill = tweaks?.composerContrast ? customFill ?? mix(t.c.surface1, t.c.foreground, 0.09) : t.c.surface1;
  const padding = Number(tweaks?.terminalPadding ?? 0);
  const family = tweaks?.terminalFont === "maple" ? 'JetBrains Maple Mono' : "monospace";
  const weight = tweaks?.terminalWeight ?? "400";
  const corner = tweaks?.roundedSurfaces ? t.radius.panel : t.radius.control;
  const border = tweaks?.quietBorders ? "transparent" : t.c.border;
  const terminalSize = t.size("sm");
  return <SettingsSection title="Live style preview" info="Samples use the layout you are editing, including valid changes that have not saved. They do not run commands or open a chat.">
    <View style={{ flexDirection: compact ? "column" : "row", gap: t.space.sm, alignItems: "flex-start" }}>
      <View style={{ flexGrow: 1, flexBasis: compact ? "auto" : 0, alignSelf: "stretch", minWidth: 0, gap: t.space.xs }}>
        <Text style={t.text.label}>Composer</Text>
        <View testID="morphise-composer-style-preview" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: t.space.sm, backgroundColor: fill, borderColor: border, borderWidth: 1, borderRadius: corner, padding: t.space.sm }}><Text style={[t.text.body, { flex: 1 }]}>Message the agent{tweaks?.pasteImageNames ? " [preview.png]" : ""}</Text><Icon name="ArrowUp" size={16} color={t.c.foregroundMuted} /></View>
      </View>
      <View style={{ flexGrow: 1, flexBasis: compact ? "auto" : 0, alignSelf: "stretch", minWidth: 0, gap: t.space.xs }}>
        <Text style={t.text.label}>Terminal · {tweaks?.terminalPadding === undefined ? "Paseo padding" : `${padding} px padding`}</Text>
        <View testID="morphise-terminal-style-preview" style={{ backgroundColor: t.c.surface1, borderColor: border, borderWidth: 1, borderRadius: corner, padding: t.space.xs }}><View testID="morphise-terminal-padding-preview" style={{ padding }}><Text style={{ color: t.c.foreground, fontFamily: family, fontWeight: weight, fontSize: terminalSize, lineHeight: Math.round(terminalSize * Number(tweaks?.terminalLineHeight ?? 1.25)) }}>$ npm test{"\n"}Tests passed</Text></View></View>
      </View>
    </View>
  </SettingsSection>;
}
