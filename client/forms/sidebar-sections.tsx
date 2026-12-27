import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { AUXILIARY_SECTIONS, AUXILIARY_SECTION_TITLES, bottomSectionSettings, sidebarPanelOrder } from "../../shared/sidebar-sections";
import { quickChatSidebarSettings } from "../../shared/quick-chat-sidebar";
import { useDeviceValue } from "../device-choices";
import { SettingsSection } from "../settings-section";
import { IconButton, tokens } from "../ui/kit";
import { type SettingsLook, StoredSettingStatus, SwitchField } from "./fields";

export function SidebarSectionsSetting({ theme, compact }: Pick<SettingsLook, "theme" | "compact">) {
  const stored = useSettings(bottomSectionSettings);
  const quick = useSettings(quickChatSidebarSettings);
  const [bots, setBots, , botsError] = useDeviceValue(stored, "botsVisible", true);
  const [savedOrder, setOrder, , orderError] = useDeviceValue(stored, "panelOrder", null);
  const [chats, setChats, , chatsError] = useDeviceValue(quick, "enabled", true);
  const t = tokens(theme, compact);
  const controls = { ...t, control: compact ? 44 : t.control };
  if (stored.status !== "ready") return <StoredSettingStatus title="Sidebar sections" label="Sidebar sections on this device" stored={stored} />;
  const order = sidebarPanelOrder(savedOrder).filter((id): id is typeof AUXILIARY_SECTIONS[number] => id !== "main");
  const move = (index: number, by: number) => {
    const next = [...order];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    setOrder(next);
  };
  return <SettingsSection title="Sidebar sections" info="Saved on this device and applied immediately. Bots and Quick Chats appear on wider layouts. The main workspace list stays first.">
    <SettingsCard>
      <SwitchField label="Show Bots" hint="Bot chats from Botwise. Requires Botwise to be enabled." value={bots} onChange={setBots} error={botsError} />
      {quick.status === "ready" ? <SwitchField label="Show Quick Chats" hint="The chat list below your workspaces. The Quick Chat shortcut stays available." value={chats} onChange={setChats} error={chatsError} /> : <StoredSettingStatus title="Quick Chats" label="Quick Chats visibility" stored={quick} />}
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={t.text.body}>Section order</Text>
        {order.map((id, index) => <View key={id} testID={`sidebar-order-${id}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: compact ? 44 : 36 }}>
          <Text style={[t.text.body, { flex: 1 }]}>{AUXILIARY_SECTION_TITLES[id]}</Text>
          <IconButton t={controls} outlined icon="ChevronUp" label={`Move ${AUXILIARY_SECTION_TITLES[id]} up`} disabled={index === 0} onPress={() => move(index, -1)} />
          <IconButton t={controls} outlined icon="ChevronDown" label={`Move ${AUXILIARY_SECTION_TITLES[id]} down`} disabled={index === order.length - 1} onPress={() => move(index, 1)} />
        </View>)}
        {orderError ? <Text accessibilityRole="alert" style={t.text.danger}>{orderError}</Text> : null}
      </View>
    </SettingsCard>
  </SettingsSection>;
}
