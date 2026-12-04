import { useState } from "react";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsSection } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { findSettings, pagePath } from "../shared/settings-directory";

/** Finds a settings page by topic. Matches page names and topics only; saved values and secrets are never searched. */
export function SettingsDirectory({ open, theme }: { open(id: string): void; theme: PluginSurfaceProps["theme"] }) {
  const [query, setQuery] = useState("");
  const matches = query.trim() ? findSettings(query) : [];
  return (
    <SettingsSection title="Find a setting" info="Searches page names and topics. Saved values and secrets are never searched.">
      <SettingsInput label="Search Morphise settings" initialValue="" onChangeText={setQuery} placeholder="Status rings, model memory, run output" />
      {query.trim() ? (
        matches.length ? (
          <SettingsCard>{matches.map((value) => <SettingsAction key={value.id} label={pagePath(value.id) ?? value.title} actionLabel={`Open ${value.title} settings`} onPress={() => open(value.id)} />)}</SettingsCard>
        ) : (
          <Text style={{ color: theme.colors.foregroundMuted }}>No settings pages match. Try a broader topic.</Text>
        )
      ) : null}
    </SettingsSection>
  );
}
