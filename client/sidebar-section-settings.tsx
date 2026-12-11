import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { BOTTOM_SECTION_TITLES, bottomSectionSettings, DEFAULT_BOTTOM_SECTIONS, moveSidebarPanel, sidebarPanelOrder, STATUS_SECTIONS, STATUS_SECTION_TITLES, type StatusSection } from "../shared/sidebar-sections";
import { useDeviceValue } from "./device-choices";
import { SettingsSection } from "./settings-section";
import { StoredSettingStatus } from "./forms/fields";
import { Button, type Tokens } from "./ui/kit";
import { useValue } from "./profile-store";
import { externalSidebarSections } from "./sidebar-section-registry";

export function BottomSectionSettings({ t }: { t: Tokens }) {
  const stored = useSettings(bottomSectionSettings);
  const [saved, save, , error] = useDeviceValue(stored, "panelOrder", null);
  const [design, saveDesign, , designError] = useDeviceValue(stored, "design", "classic");
  const [statusOrder, saveStatusOrder, , statusError] = useDeviceValue(stored, "statusOrder", [...STATUS_SECTIONS]);
  const [scrollbar, saveScrollbar, , scrollbarError] = useDeviceValue(stored, "scrollbar", null);
  const [sticky, saveSticky, , stickyError] = useDeviceValue(stored, "stickyHeaders", true);
  const [details, saveDetails, , detailsError] = useDeviceValue(stored, "headerDetails", true);
  const external = useValue(externalSidebarSections);
  const order = sidebarPanelOrder(saved, stored.status === "ready" ? stored.values.order : DEFAULT_BOTTOM_SECTIONS, external);
  if (stored.status !== "ready") return <StoredSettingStatus title="Sidebar design and sections" label="Sidebar layout" stored={stored} />;
  const controls = (items: readonly string[], id: string, index: number, title: string, change: (next: string[]) => void) => <View style={{ flexDirection: "row", gap: 8 }}><Button t={t} size="sm" icon="ArrowUp" label="Move up" accessibilityLabel={`Move ${title} up`} disabled={index === 0 || stored.saving} onPress={() => change(moveSidebarPanel(items, id, -1))} /><Button t={t} size="sm" icon="ArrowDown" label="Move down" accessibilityLabel={`Move ${title} down`} disabled={index === items.length - 1 || stored.saving} onPress={() => change(moveSidebarPanel(items, id, 1))} /></View>;
  return <>
    <SettingsSection title="Sidebar design" info="Saved on this device. Status groups work by attention, activity and completion; Classic keeps your existing grouping."><SettingsCard>
      <View style={{ padding: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{(["classic", "status"] as const).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={value === "classic" ? "Classic" : "Status"} aria-checked={design === value} accessibilityState={{ checked: design === value, disabled: stored.saving }} disabled={stored.saving} onPress={() => saveDesign(value)} style={({ pressed }) => ({ minHeight: t.compact ? 44 : 36, paddingHorizontal: 16, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: design === value ? t.c.accent : t.c.border, backgroundColor: pressed || design === value ? t.c.surface2 : t.c.surface1 })}><Text style={t.text.body}>{value === "classic" ? "Classic" : "Status"}</Text></Pressable>)}</View>
      {designError ? <Text accessibilityRole="alert" style={t.text.danger}>{designError}</Text> : null}
      <SettingsSwitch label="Show scrollbar" hint="The workspace list's scrollbar. Off by default in Status, on in Classic; the list still scrolls either way." value={scrollbar ?? design !== "status"} disabled={stored.saving} onValueChange={(value) => saveScrollbar(value)} error={scrollbarError} />
      <SettingsSwitch label="Sticky section headers" hint="Status design: a section's header stays at the top of the list while you scroll through its rows, until the next section's header takes its place." value={sticky} disabled={stored.saving} onValueChange={(value) => saveSticky(value)} error={stickyError} />
      <SettingsSwitch label="Section header details" hint="Status design: a short summary beside each section's count. Awaiting says why items wait (permission, failed, unread), Ongoing the longest run, Completed the latest finish." value={details} disabled={stored.saving} onValueChange={(value) => saveDetails(value)} error={detailsError} />
    </SettingsCard></SettingsSection>
    <SettingsSection title="Sidebar sections" info="Move sections above or below Main list. Empty sections take no space. Quick Chats and Bots stay hidden on compact layouts; Botwise controls its own placement."><SettingsCard>
      {order.map((id, index) => { const title = id === "main" ? "Main list" : BOTTOM_SECTION_TITLES[id] ?? id; return <View key={id} style={{ padding: 12, gap: 8 }}><Text style={t.text.body}>{title}</Text>{controls(order, id, index, title, save)}</View>; })}
      <View style={{ padding: 12 }}><Button t={t} label="Reset section order" disabled={stored.saving} onPress={() => save(null)} /></View>
      {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
    </SettingsCard></SettingsSection>
    <SettingsSection title="Status group order" info="Applies to the Status design. You can also drag a section's header in the sidebar. Sections with items open and empty ones fold by themselves; each heading lets you expand or collapse its group."><SettingsCard>
      {statusOrder.map((id, index) => <View key={id} style={{ padding: 12, gap: 8 }}><Text style={t.text.body}>{STATUS_SECTION_TITLES[id]}</Text>{controls(statusOrder, id, index, STATUS_SECTION_TITLES[id], (next) => saveStatusOrder(next as StatusSection[]))}</View>)}
      <View style={{ padding: 12 }}><Button t={t} label="Reset status group order" disabled={stored.saving} onPress={() => saveStatusOrder([...STATUS_SECTIONS])} /></View>
      {statusError ? <Text accessibilityRole="alert" style={t.text.danger}>{statusError}</Text> : null}
    </SettingsCard></SettingsSection>
  </>;
}
