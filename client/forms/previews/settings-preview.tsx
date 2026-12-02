import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import type { Profile } from "../../../shared/profile";
import { STATUS_TITLES } from "../../../shared/arrange";
import { chatLook } from "../../../shared/chat-view";
import { Icon } from "../../ui/kit";
import { SettingsExample } from "../../settings-section";

export function SidebarPreview({ theme, profile }: { theme: PluginTheme; profile: Profile }) {
  const view = profile.sidebar.view;
  const c = theme.colors;
  return <View accessibilityLabel="Sidebar example" style={{ padding: 16, gap: 8, borderWidth: 1, borderColor: c.border, borderRadius: 8, marginBottom: 12 }}>
    <Text style={{ color: c.foreground, fontWeight: "600" }}>Sidebar preview · sample workspaces</Text>
    <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>Group: {view.groupBy} · Sort: {view.orderBy} · {view.list}</Text>
    {(view.orderBy === "status" ? view.statusOrder.slice(0, 3) : ["running", "needs_input", "done"] as const).map((status, index) => <View key={status} style={{ gap: 4, paddingVertical: view.density === "spacious" ? 12 : view.density === "compact" ? 3 : 7, borderBottomWidth: 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="Folder" size={14} color={c.foregroundMuted} /><Text style={{ color: c.foreground, flexShrink: 1 }}>{view.titleSource === "branch" ? ["fix/login", "feat/search", "docs/setup"][index] : ["Fix login redirect", "Add search", "Update setup guide"][index]}</Text></View>
      <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{STATUS_TITLES[status]}{view.details.branch ? " · feature/example" : ""}{view.details.diff ? " · +12 -3" : ""}{view.details.project ? " · sample-app" : ""}</Text>
      {view.showAgents && view.singleChat !== "hide" ? <Text style={{ color: c.foregroundMuted, fontSize: 12, paddingLeft: 22 }}>Sample chat{view.showSubAgents !== false ? " / helper" : ""}</Text> : null}
    </View>)}
    <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>Illustration of profile choices. Device styling and filtering are described beside their controls. Nothing here opens a workspace.</Text>
  </View>;
}

export function CustomControlsPreview({ theme, profile, prompts, area = "buttons" }: { theme: PluginTheme; profile: Profile; prompts: readonly { title: string; text: string; starred: boolean }[]; area?: "buttons" | "commands" | "prompts" }) {
  const c = theme.colors;
  const groups = [
    { title: "Sidebar header", labels: profile.sidebar.headerRows.map((item) => item.label) },
    { title: "Sidebar footer", labels: profile.sidebar.footerRows.map((item) => item.label) },
    { title: "Workspace header", labels: profile.header.buttons.map((item) => `${item.label || item.title}${"menu" in item ? ` (${item.menu.length} menu choices)` : ""}`) },
    { title: "Message box pills", labels: profile.composer.pills.map((item) => item.label || item.title) },
    { title: "Message box controls", labels: profile.composer.controls.map((item) => `${item.title} · ${item.kind}`) },
    { title: "Slash commands", labels: profile.slashCommands.map((item) => `/${item.name} ${item.argumentHint || ""} · ${item.description}`) },
    { title: "Command Center", labels: profile.commandCenter.map((item) => item.title) },
    { title: "New workspace presets", labels: profile.newWorkspace.presets.map((item) => `${item.label} · ${item.isolation || "unchanged isolation"}`) },
    { title: "Saved prompts", labels: prompts.map((item) => `${item.starred ? "Starred · " : ""}${item.title}`) },
  ];
  return <View accessibilityLabel="Custom controls preview" style={{ padding: 16, gap: 14, borderWidth: 1, borderColor: c.border, borderRadius: 8, marginBottom: 12 }}>
    <Text style={{ color: c.foreground, fontWeight: "600" }}>Preview · your current draft</Text>
    <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>Read-only labels and choices. Buttons, commands and prompts below never dispatch an action.</Text>
    {(area === "buttons" ? groups.slice(0, 5) : area === "commands" ? groups.slice(5, 8) : groups.slice(8)).map((group) => <View key={group.title} style={{ gap: 6 }}><Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{group.title} · {group.labels.length}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{group.labels.length ? group.labels.slice(0, 6).map((label, index) => <View key={index} style={{ maxWidth: "100%", borderWidth: 1, borderColor: c.border, borderRadius: 6, padding: 8 }}><Text style={{ color: c.foreground, fontSize: 12, flexShrink: 1 }}>{label || "Untitled"}</Text></View>) : <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>No custom entries yet. Add one below.</Text>}</View>{group.labels.length > 6 ? <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>+{group.labels.length - 6} more. All entries remain editable below.</Text> : null}</View>)}
  </View>;
}

export function ProfileBehaviorPreview({ theme, profile, layoutName }: { theme: PluginTheme; profile: Profile; layoutName: string }) {
  const look = chatLook(profile.chat);
  return <SettingsExample theme={theme} title="Layout behavior preview">{layoutName}: {profile.sidebar.view.enabled ? "Morphise sidebar available" : "Morphise sidebar disabled"}. Chat density: {look.density}. {profile.style.enabled ? "Custom style layer enabled; arbitrary CSS is not executed in this preview." : "Custom style layer disabled."} Changes edit this layout; saved prompts are shared by all layouts.</SettingsExample>;
}
