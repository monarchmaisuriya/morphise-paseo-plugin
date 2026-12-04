import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import type { Profile } from "../../../shared/profile";
import { STATUS_TITLES } from "../../../shared/arrange";
import { Icon } from "../../ui/kit";

export function SidebarPreview({ theme, profile }: { theme: PluginTheme; profile: Profile }) {
  const view = profile.sidebar.view;
  const c = theme.colors;
  return <View accessibilityLabel="Sidebar example" style={{ padding: 16, gap: 8, borderWidth: 1, borderColor: c.border, borderRadius: 8, marginBottom: 12 }}>
    <Text style={{ color: c.foreground, fontWeight: "600" }}>Sidebar preview</Text>
    <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>Group: {view.groupBy} · Sort: {view.orderBy} · {view.list}</Text>
    {(view.orderBy === "status" ? view.statusOrder.slice(0, 3) : ["running", "needs_input", "done"] as const).map((status, index) => <View key={status} style={{ gap: 4, paddingVertical: view.density === "spacious" ? 12 : view.density === "compact" ? 3 : 7, borderBottomWidth: 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="Folder" size={14} color={c.foregroundMuted} /><Text style={{ color: c.foreground, flexShrink: 1 }}>{view.titleSource === "branch" ? ["fix/login", "feat/search", "docs/setup"][index] : ["Fix login redirect", "Add search", "Update setup guide"][index]}</Text></View>
      <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{STATUS_TITLES[status]}{view.details.branch ? " · feature/example" : ""}{view.details.diff ? " · +12 -3" : ""}{view.details.project ? " · sample-app" : ""}</Text>
      {view.showAgents && view.singleChat !== "hide" ? <Text style={{ color: c.foregroundMuted, fontSize: 12, paddingLeft: 22 }}>Sample chat{view.showSubAgents !== false ? " / helper" : ""}</Text> : null}
    </View>)}
  </View>;
}
