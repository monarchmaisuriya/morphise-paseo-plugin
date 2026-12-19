import type { ReactNode } from "react";
import { View } from "react-native";
import type { SettingsLook } from "./fields";
import { ProviderCheckPreferences } from "./provider-checks";
import { AgentTreeNotificationPreferences } from "./agent-tree-notifications";
import { BrowserCheckPreferences } from "./browser-check";
import { ClaudeArtifactsPreferences } from "./claude-artifacts";

export function AgentsBoardTab(form: SettingsLook): ReactNode {
  return (
    <View style={{ gap: 12 }}>
      <AgentTreeNotificationPreferences form={form} />
      <BrowserCheckPreferences form={form} />
      <ClaudeArtifactsPreferences form={form} />
      <ProviderCheckPreferences form={form} />
    </View>
  );
}
