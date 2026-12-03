import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { providerUpdateSettings } from "../../shared/provider-updates";
import { SettingsSection } from "../settings-section";
import type { SettingsLook } from "./fields";

export function ProviderCheckPreferences({ form }: { form: SettingsLook }) {
  const stored = useSettings(providerUpdateSettings);
  const [error, setError] = useState<string | null>(null);
  if (stored.status !== "ready") return <Text style={{ color: form.theme.colors.foregroundMuted }}>{stored.status === "loading" ? "Loading provider check preferences…" : "Provider check preferences could not be read; scheduled checks remain disabled until valid settings are available."}</Text>;
  return <SettingsSection title="Provider version checks" info="Off by default. When enabled, this daemon checks Claude, Codex and OpenCode stable npm metadata at most once per day, without transcript text or credentials. It never installs software. Attempt time and last result are kept in Morphise's local plugin cache; a crash can consume a day's check. Manual checks remain available."><SettingsCard><SettingsSwitch label="Daily provider version checks" value={stored.values.daily} onValueChange={(daily) => { if (stored.saving) return; setError(null); void stored.save({ daily }, stored.revision).then((saved) => { if (!saved) setError("Provider check preference was not saved; inspect the error and try again"); }, (reason: unknown) => setError(String(reason))); }} /></SettingsCard>{stored.saveError || error ? <Text accessibilityRole="alert" style={{ color: form.theme.colors.statusDanger }}>{stored.saveError ?? error}</Text> : null}</SettingsSection>;
}
