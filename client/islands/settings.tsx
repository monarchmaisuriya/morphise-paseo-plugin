// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/settings-screen.tsx
import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsRow, SettingsSelect, SettingsSwitch, Shortcut } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { MAX_SPACING, islandSettings, type Spacing } from "../../shared/islands/settings";
import { useDeviceValue } from "../device-choices";
import { StoredSettingStatus } from "../forms/fields";
import { IconButton, useTokens } from "../ui/kit";
import { SettingsSection } from "../settings-section";
import { useIslandLayout } from "./layout";
import { useDialogAdded } from "./store";

const SPACING_OPTIONS: { value: Spacing; label: string }[] = [
  { value: "snug", label: "Snug" },
  { value: "comfortable", label: "Comfortable" },
  { value: "airy", label: "Airy" },
  { value: "custom", label: "Custom" },
];

/** Settings, General, Islands: the floating layout and the New workspace dialog, each with its own switch. */
export function IslandSettings({ theme, layout }: PluginSurfaceProps) {
  const stored = useSettings(islandSettings);
  useIslandLayout(theme);
  const [floating, saveLayout, , layoutError] = useDeviceValue(stored, "layout", false);
  const [spacing, saveSpacing, , spacingError] = useDeviceValue(stored, "spacing", "comfortable");
  const [customSpacing, saveCustomSpacing, , customSpacingError] = useDeviceValue(stored, "customSpacing", 12);
  const t = useTokens(theme, layout.compact);
  const [dialog, saveDialog, , dialogError] = useDeviceValue(stored, "dialog", false);
  const dialogAdded = useDialogAdded();
  if (stored.status !== "ready") return <StoredSettingStatus title="Islands" label="Islands" stored={stored} />;
  return <>
    <SettingsSection title="Floating layout" info="Saved on this device. Desktop and browser windows only. In the Mac app the top and left edges keep 6 px at most, so the window buttons fit. While it is on, Settings → Appearance also lists two themes made for it: Floating Islands · Night and Floating Islands · Day. From the Floating Islands plugin by Jeroen Frenken (MIT).">
      <SettingsCard>
        <SettingsSwitch label="Floating islands" hint="The sidebar, the workspace and the files panel become rounded panels with space between them." value={floating} disabled={stored.saving} onValueChange={saveLayout} error={layoutError} />
        <SettingsSelect<Spacing> label="Spacing" hint="The space around each panel: 6, 10 or 16 px, or your own." value={spacing} disabled={stored.saving || !floating} options={SPACING_OPTIONS} onValueChange={saveSpacing} error={spacingError} />
        {spacing === "custom" ? <SettingsRow label="Custom spacing" hint={`From 0 to ${MAX_SPACING} px. The corners get rounder with it.`} error={customSpacingError}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconButton t={t} icon="Minus" label="Less space" disabled={!floating || customSpacing <= 0} onPress={() => saveCustomSpacing(customSpacing - 1)} />
            <Text accessibilityLiveRegion="polite" style={[t.text.body, { minWidth: 44, textAlign: "center", fontVariant: ["tabular-nums"] }]}>{`${customSpacing} px`}</Text>
            <IconButton t={t} icon="Plus" label="More space" disabled={!floating || customSpacing >= MAX_SPACING} onPress={() => saveCustomSpacing(customSpacing + 1)} />
          </View>
        </SettingsRow> : null}
      </SettingsCard>
    </SettingsSection>
    <SettingsSection title="New workspace dialog" info="Saved on this device. Desktop and browser windows only. Also moves the Command Center to the middle of the window. From the Floating Islands plugin by Jeroen Frenken (MIT).">
      <SettingsCard>
        <SettingsSwitch label="Open New workspace as a dialog" hint="The shortcut, the sidebar's New workspace button and a project's New workspace row open a dialog over the current workspace. Off opens Paseo's own page." value={dialog} disabled={stored.saving} onValueChange={saveDialog} error={dialogError} />
        {dialog && dialogAdded ? <SettingsRow label="Shortcut" hint="Change it in Settings → Shortcuts."><Shortcut action="workspace.new" /></SettingsRow> : null}
      </SettingsCard>
    </SettingsSection>
  </>;
}
