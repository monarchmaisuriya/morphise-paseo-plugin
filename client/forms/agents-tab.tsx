import { useSettings } from "@getpaseo/plugin/client";
import { Loading, SettingsAction, SettingsCard } from "@getpaseo/plugin/client/ui";
import { SettingsSection } from "../settings-section";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { agentsBoardSettings } from "../../shared/agents-board";
import { tokens } from "../ui/kit";
import { type SettingsLook, SwitchField } from "./fields";
import { ProviderCheckPreferences } from "./provider-checks";
import { AgentTreeNotificationPreferences } from "./agent-tree-notifications";
import { BrowserCheckPreferences } from "./browser-check";
import { ClaudeArtifactsPreferences } from "./claude-artifacts";

// Settings, Agents: whether the Workbench lists the Agents view. A separate host record ("agents-board"), so it saves on its
// own. What its cards show and which agents its lanes hold are fixed (shared/agents-board.ts).
function AgentsBoardSettingsForm({ form }: { form: SettingsLook }) {
  const stored = useSettings(agentsBoardSettings);
  const t = tokens(form.theme, form.compact);
  if (stored.status === "loading") return <Loading />;
  if (stored.status === "error" || stored.status === "invalid") {
    const invalid = stored.status === "invalid";
    return (
      <SettingsSection title="Agents tab">
        <Text style={t.text.danger}>Could not read the Agents tab settings: {stored.error}.</Text>
        <SettingsCard>
          {invalid ? <SettingsAction label="Put back the defaults" actionLabel="Reset" onPress={() => void stored.reset()} /> : <SettingsAction label="Try again" actionLabel="Retry" onPress={() => void stored.reload()} />}
        </SettingsCard>
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title="Agents tab" info="The Workbench's Agents view: every agent on this host by status (Waiting, To review, Running, Done and Archived), as a list or as lanes; pick with List or Board at its top.">
      <SettingsCard>
        <SwitchField label="Show the Agents view" hint="Lists Agents in the Workbench, beside Tasks. When this is off, Agents is listed only while an agent waits on you (it is where you answer them), and no agents are read for it until you open it." value={stored.values.enabled} onChange={(enabled) => void stored.save({ ...stored.values, enabled }, stored.revision)} error={stored.saveError ?? null} />
      </SettingsCard>
    </SettingsSection>
  );
}

export function AgentsBoardTab(form: SettingsLook): ReactNode {
  return (
    <View style={{ gap: 12 }}>
      <AgentTreeNotificationPreferences form={form} />
      <BrowserCheckPreferences form={form} />
      <ClaudeArtifactsPreferences form={form} />
      <AgentsBoardSettingsForm form={form} />
      <ProviderCheckPreferences form={form} />
    </View>
  );
}
