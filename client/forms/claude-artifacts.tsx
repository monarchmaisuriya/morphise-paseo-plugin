import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { claudeArtifactsSettings } from "../../shared/claude-artifacts";
import { SettingsSection } from "../settings-section";
import type { SettingsLook } from "./fields";

export function ClaudeArtifactsPreferences({ form }: { form: SettingsLook }) {
  const stored = useSettings(claudeArtifactsSettings);
  const [error, setError] = useState<string | null>(null);
  if (stored.status !== "ready") return <Text style={{ color: form.theme.colors.foregroundMuted }}>{stored.status === "loading" ? "Loading Claude Artifacts preference…" : "Claude Artifacts preference could not be loaded"}</Text>;
  return (
    <SettingsSection title="Claude Artifacts" info="Off by default. When on, Claude agents get claude.ai's Artifacts tools: they can publish a page as an artifact, update it, read and list your artifacts, delete them, and read and answer their comments. Artifacts go to claude.ai under the account the Claude provider is signed in with, private until you share them there. Needs a claude.ai sign-in (an API key gets no Artifacts tools). Applies to Claude agents started or reopened after the change. It uses a Claude Code switch Anthropic hasn't documented, so a Claude Code update can stop it working.">
      <SettingsCard>
        <SettingsSwitch label="Give Claude agents claude.ai Artifacts" value={stored.values.enabled} onValueChange={(enabled) => { if (stored.saving) return; setError(null); void stored.save({ enabled }, stored.revision).then((saved) => { if (!saved) setError("Claude Artifacts preference was not saved; try again"); }, (reason: unknown) => setError(String(reason))); }} />
      </SettingsCard>
      {stored.saveError || error ? <Text accessibilityRole="alert" style={{ color: form.theme.colors.statusDanger }}>{stored.saveError ?? error}</Text> : null}
    </SettingsSection>
  );
}
