// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { Loading, SettingsAction, SettingsCard, SettingsRow, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { SettingsSection } from "../settings-section";
import { ScrollView, Text, View } from "react-native";
import { autofixSettings, type AutofixSettings } from "../../shared/auto-fix/settings";

export function AutofixSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(autofixSettings);
  if (settings.status === "loading") return <Loading />;
  if (settings.status !== "ready") return <SettingsSection title="Auto-fix"><SettingsCard><SettingsRow label="Settings unavailable" error={settings.status === "error" ? settings.error : "Saved values are invalid. Reset settings to resume Auto-fix."} /><SettingsAction label="Reset to defaults" actionLabel="Reset" onPress={() => void settings.reset()} /></SettingsCard></SettingsSection>;
  const { values, revision } = settings;
  const save = (patch: Partial<AutofixSettings>) => void settings.save({ ...values, ...patch }, revision);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.surface0 }}><View style={{ padding: layout.compact ? 16 : 24 }}>
      {settings.saveError ? <Text accessibilityRole="alert" style={{ color: theme.colors.statusDanger }}>{settings.saveError}</Text> : null}
      {/* How Auto-fix watches and what it asks the agent to do are fixed (shared/auto-fix/settings.ts); only detection is a choice. */}
      <SettingsSection title="Auto-fix"><SettingsCard>
        <SettingsSwitch label="Automatic PR detection" hint="Resume detection only for agents already explicitly opted in. Never enables a new agent." value={values.autoEnableOnPrDetected} disabled={settings.saving} onValueChange={(value) => save({ autoEnableOnPrDetected: value })} />
      </SettingsCard></SettingsSection>
    </View></ScrollView>
  );
}
