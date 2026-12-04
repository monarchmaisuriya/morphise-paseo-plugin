import type { PluginTheme } from "@getpaseo/plugin";
import { SettingsSection as HostSection, type SettingsSectionProps } from "@getpaseo/plugin/client/ui";
import { createContext } from "react";

const SettingsTheme = createContext<PluginTheme | null>(null);
export const SettingsPresentation = SettingsTheme.Provider;

/** Paseo's settings section. Section help goes in `info`, the header's tip, never a paragraph above the card. */
export function SettingsSection(props: SettingsSectionProps) {
  return <HostSection {...props} />;
}
