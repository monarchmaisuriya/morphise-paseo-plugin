import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { browserCheckSettings } from "../../shared/workspace-browser";
import { SettingsSection } from "../settings-section";
import type { SettingsLook } from "./fields";

export function BrowserCheckPreferences({ form }: { form: SettingsLook }) {
  const stored = useSettings(browserCheckSettings);
  const [error, setError] = useState<string | null>(null);
  if (stored.status !== "ready") return <Text style={{ color: form.theme.colors.foregroundMuted }}>{stored.status === "loading" ? "Loading browser preferences…" : "Browser preferences could not be loaded"}</Text>;
  return (
    <SettingsSection title="Workspace browser" info="Off by default. When on, agents you start are asked to check a user-interface change in Paseo's workspace browser before saying it is done. It needs Paseo's browser tools, under Settings › Host › Tools & prompts, and the desktop app. Applies to agents started or reopened after the change.">
      <SettingsCard>
        <SettingsSwitch label="Ask agents to check UI changes in the browser" value={stored.values.askAgentsToCheck} onValueChange={(askAgentsToCheck) => { if (stored.saving) return; setError(null); void stored.save({ askAgentsToCheck }, stored.revision).then((saved) => { if (!saved) setError("Browser preference was not saved; try again"); }, (reason: unknown) => setError(String(reason))); }} />
      </SettingsCard>
      {stored.saveError || error ? <Text accessibilityRole="alert" style={{ color: form.theme.colors.statusDanger }}>{stored.saveError ?? error}</Text> : null}
    </SettingsSection>
  );
}
