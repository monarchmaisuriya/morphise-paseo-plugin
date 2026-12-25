// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/settings-screen.tsx
import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsRow, SettingsSelect, SettingsSwitch, Shortcut } from "@getpaseo/plugin/client/ui";
import { islandSettings, type Spacing } from "../../shared/islands/settings";
import { useDeviceValue } from "../device-choices";
import { StoredSettingStatus } from "../forms/fields";
import { SettingsSection } from "../settings-section";
import { useDialogAdded } from "./store";

const SPACING_OPTIONS: { value: Spacing; label: string }[] = [
  { value: "snug", label: "Snug" },
  { value: "comfortable", label: "Comfortable" },
  { value: "airy", label: "Airy" },
];

/** Settings, General, Islands: the floating layout and the New workspace dialog, each with its own switch. */
export function IslandSettings(_props: PluginSurfaceProps) {
  const stored = useSettings(islandSettings);
  const [layout, saveLayout, , layoutError] = useDeviceValue(stored, "layout", false);
  const [spacing, saveSpacing, , spacingError] = useDeviceValue(stored, "spacing", "comfortable");
  const [header, saveHeader, , headerError] = useDeviceValue(stored, "header", true);
  const [switcher, saveSwitcher, , switcherError] = useDeviceValue(stored, "switcher", true);
  const [dialog, saveDialog, , dialogError] = useDeviceValue(stored, "dialog", false);
  const dialogAdded = useDialogAdded();
  if (stored.status !== "ready") return <StoredSettingStatus title="Islands" label="Islands" stored={stored} />;
  return <>
    <SettingsSection title="Floating layout" info="Saved on this device. Desktop and browser windows only. While it is on, Settings → Appearance also lists two themes made for it: Floating Islands · Night and Floating Islands · Day. From the Floating Islands plugin by Jeroen Frenken (MIT).">
      <SettingsCard>
        <SettingsSwitch label="Floating islands" hint="The sidebar, the workspace and the files panel become rounded panels with space between them." value={layout} disabled={stored.saving} onValueChange={saveLayout} error={layoutError} />
        <SettingsSelect<Spacing> label="Spacing" hint="The space around each panel." value={spacing} disabled={stored.saving || !layout} options={SPACING_OPTIONS} onValueChange={saveSpacing} error={spacingError} />
        <SettingsSwitch label="Floating header and panes" hint="The title, the header's buttons and every pane of a split are panels of their own." value={header} disabled={stored.saving || !layout} onValueChange={saveHeader} error={headerError} />
        <SettingsSwitch label="Recent workspaces in the header" hint="Buttons for the three workspaces used last, beside the title. Needs the floating header." value={switcher} disabled={stored.saving || !layout || !header} onValueChange={saveSwitcher} error={switcherError} />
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
