import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { agentTreeNotificationSettings } from "../../shared/agent-tree-notifications";
import { SettingsSection } from "../settings-section";
import type { SettingsLook } from "./fields";

export function AgentTreeNotificationPreferences({ form }: { form: SettingsLook }) {
  const stored = useSettings(agentTreeNotificationSettings);
  const [error, setError] = useState<string | null>(null);
  if (stored.status !== "ready") return <Text style={{ color: form.theme.colors.foregroundMuted }}>{stored.status === "loading" ? "Loading notification preferences…" : "Notification preferences could not be loaded"}</Text>;
  return (
    <SettingsSection title="Agent tree notifications" info="On by default. Sends one notification when an agent and its subagents on this host are done, instead of one each time a parent pauses for its subagents. Paseo 0.22 and later already hold their own Agent finished notification while an agent waits on subagents it subscribed to; this also covers subagents with no subscription. Stays quiet while subagents work, skips turns with only tool calls, and flags a turn stuck in running for a few minutes. Turn off Paseo's own Agent finished notification while this is on, or a finished agent is announced twice. Reads agent state on this daemon only; nothing leaves the machine.">
      <SettingsCard>
        <SettingsSwitch label="Notify when an agent tree is done or stuck" value={stored.values.enabled} onValueChange={(enabled) => { if (stored.saving) return; setError(null); void stored.save({ enabled }, stored.revision).then((saved) => { if (!saved) setError("Notification preference was not saved; try again"); }, (reason: unknown) => setError(String(reason))); }} />
      </SettingsCard>
      {stored.saveError || error ? <Text accessibilityRole="alert" style={{ color: form.theme.colors.statusDanger }}>{stored.saveError ?? error}</Text> : null}
    </SettingsSection>
  );
}
