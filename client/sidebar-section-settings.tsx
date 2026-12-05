import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { BOTTOM_SECTION_TITLES, bottomSectionOrder, bottomSectionSettings, DEFAULT_BOTTOM_SECTIONS, moveBottomSection, PINNED_BOTTOM_SECTION } from "../shared/sidebar-sections";
import { useDeviceValue } from "./device-choices";
import { SettingsSection } from "./settings-section";
import { StoredSettingStatus } from "./forms/fields";
import { Button, type Tokens } from "./ui/kit";
import { useValue } from "./profile-store";
import { externalSidebarSections } from "./sidebar-section-registry";

export function BottomSectionSettings({ t }: { t: Tokens }) {
  const stored = useSettings(bottomSectionSettings);
  const [saved, save, , error] = useDeviceValue(stored, "order", DEFAULT_BOTTOM_SECTIONS);
  const external = useValue(externalSidebarSections);
  const order = bottomSectionOrder(saved, [...DEFAULT_BOTTOM_SECTIONS, ...saved, ...external]);
  if (stored.status !== "ready") return <StoredSettingStatus title="Bottom sections" label="Bottom section order" stored={stored} />;
  return <SettingsSection title="Bottom sections" info="Saved on this device. Reminders always comes first. New sections from other plugins appear at the end."><SettingsCard>
    {order.map((id, index) => id === PINNED_BOTTOM_SECTION ? <View key={id} style={{ padding: 12, gap: 4 }}><Text style={t.text.body}>{BOTTOM_SECTION_TITLES[id] ?? id}</Text><Text style={t.text.meta}>Always first</Text></View> : <View key={id} style={{ padding: 12, gap: 8 }}><Text style={t.text.body}>{BOTTOM_SECTION_TITLES[id] ?? id}</Text><View style={{ flexDirection: "row", gap: 8 }}><Button t={t} size="sm" icon="ArrowUp" label="Move up" accessibilityLabel={`Move ${BOTTOM_SECTION_TITLES[id] ?? id} up`} disabled={index === 0 || order[index - 1] === PINNED_BOTTOM_SECTION || stored.saving} onPress={() => save(moveBottomSection(order, id, -1))} /><Button t={t} size="sm" icon="ArrowDown" label="Move down" accessibilityLabel={`Move ${BOTTOM_SECTION_TITLES[id] ?? id} down`} disabled={index === order.length - 1 || stored.saving} onPress={() => save(moveBottomSection(order, id, 1))} /></View></View>)}
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
  </SettingsCard></SettingsSection>;
}
