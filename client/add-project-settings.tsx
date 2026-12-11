import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsInput, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { addProjectSettings } from "../shared/add-project";
import { StoredSettingStatus } from "./forms/fields";
import { useDeviceValue } from "./device-choices";
import { IndependentProjectsSettings } from "./independent-projects-settings";
import { SettingsSection } from "./settings-section";
import { tokens } from "./ui/kit";

const TABS = [
  { label: "Independent", value: "independent" },
  { label: "Existing", value: "existing" },
  { label: "Clone", value: "clone" },
  { label: "New folder", value: "new-folder" },
] as const;

/** Settings, General, Add project: the dialog switch and its choices, then the independent projects already made. */
export function AddProjectSettings(props: PluginSurfaceProps) {
  const t = tokens(props.theme, props.layout.compact);
  const stored = useSettings(addProjectSettings);
  const [replace, saveReplace, , replaceError] = useDeviceValue(stored, "replaceDialog", true);
  const [tab, saveTab, , tabError] = useDeviceValue(stored, "defaultTab", "independent");
  const [location, saveLocation, , locationError] = useDeviceValue(stored, "location", "");
  if (stored.status !== "ready") return <StoredSettingStatus title="Add project" label="Add project" stored={stored} />;
  return <>
    <SettingsSection title="Add project" info="Saved on this device. Morphise's Add project dialog has Independent first, then Paseo's Existing, Clone and New folder tabs. Independent is for a project made of several Git repositories. It opens from the sidebar's Add project button and its shortcut. Desktop and web only.">
      <SettingsCard>
        <SettingsSwitch label="Use Morphise's Add project dialog" hint="Off opens Paseo's own dialog, without the Independent tab." value={replace} disabled={stored.saving} onValueChange={(value) => saveReplace(value)} error={replaceError} />
        <SettingsSelect label="Opens on" hint="The tab the dialog starts on" value={tab} options={TABS} disabled={stored.saving || !replace} onValueChange={(value) => saveTab(value)} error={tabError} />
        <SettingsInput key={String(stored.status === "ready")} label="Default location" hint="Where Clone and New folder put a project. Empty means your home folder." initialValue={location} placeholder="~/Develop" onChangeText={(text) => saveLocation(text.trim())} disabled={stored.saving || !replace} error={locationError} />
      </SettingsCard>
      {!replace ? <Text style={t.text.meta}>Independent projects already made keep working; new ones can still be made below.</Text> : null}
    </SettingsSection>
    <IndependentProjectsSettings {...props} />
  </>;
}
