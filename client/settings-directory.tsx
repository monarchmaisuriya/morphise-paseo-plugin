import type { ComponentType } from "react";
import { useState } from "react";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsSection } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { findSettings, SETTINGS_DIRECTORY } from "../shared/settings-directory";
import { SettingsPresentation, SettingsExample } from "./settings-section";

const GROUPS = [
  { title: "Appearance and layout", ids: ["look", "sidebar", "status-bar", "layouts", "buttons"] },
  { title: "Conversations", ids: ["chat", "messages", "pages", "quick-chat", "prompts"] },
  { title: "Workflow and automation", ids: ["general", "agents", "commands", "auto-fix", "branch-bases", "branch-cleanup", "connections", "profile"] },
];

export function SettingsDirectory({ current, open, theme }: { current?: string; open(id: string): void; theme: PluginSurfaceProps["theme"] }) {
  const [query, setQuery] = useState("");
  const [browse, setBrowse] = useState(false);
  const page = SETTINGS_DIRECTORY.find((value) => value.id === current);
  const matches = findSettings(query);
  return <SettingsSection title={page ? `${page.title} settings` : "Find Morphise settings"} info="Search features and page names. Saved values and secrets are never searched.">
    {page ? <Text style={{ color: theme.colors.foregroundMuted }}>{page.scope}</Text> : null}
    <SettingsInput label="Search Morphise settings" initialValue="" onChangeText={setQuery} placeholder="Status rings, model memory, run output…" />
    {current && !query.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Browse all Morphise settings" accessibilityState={{ expanded: browse }} onPress={() => setBrowse(!browse)} style={{ minHeight: 32, justifyContent: "center" }}><Text style={{ color: theme.colors.accent, fontSize: 12 }}>{browse ? "Hide settings directory" : "Browse all settings"}</Text></Pressable> : null}
    {current === "look" && !query.trim() ? <Text style={{ color: theme.colors.foregroundMuted, paddingBottom: 8 }}>Themes, loader animations, sidebar status, navigation and advanced styling. Loader previews are near the top.</Text> : null}
    {query.trim() ? <SettingsCard><Text style={{ color: theme.colors.foregroundMuted }}>{matches.length} matching settings pages</Text>{matches.map((value) => <SettingsAction key={value.id} label={value.title} hint={value.scope} actionLabel={`Open ${value.title} settings`} onPress={() => open(value.id)} />)}{!matches.length ? <Text style={{ color: theme.colors.foregroundMuted }}>No settings pages match. Try a broader topic.</Text> : null}</SettingsCard> : !current || browse ? <View style={{ gap: 12 }}>{GROUPS.map((group) => <View key={group.title} style={{ gap: 6 }}><Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{group.title}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{group.ids.map((id) => { const entry = SETTINGS_DIRECTORY.find((item) => item.id === id)!; return <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Open ${entry.title} settings`} accessibilityState={{ selected: id === current }} onPress={() => open(id)} style={{ paddingVertical: 7, paddingHorizontal: 10, minHeight: 32, borderWidth: 1, borderColor: current === id ? theme.colors.accent : theme.colors.border, borderRadius: 6 }}><Text style={{ color: current === id ? theme.colors.accent : theme.colors.foreground, fontSize: 12 }}>{entry.title}</Text></Pressable>; })}</View></View>)}</View> : null}
  </SettingsSection>;
}

export function withSettingsDirectory(Component: ComponentType<PluginSurfaceProps>, id: string, open: (id: string) => void): ComponentType<PluginSurfaceProps> {
  return function SettingsWithSearch(props) { return <SettingsPresentation value={props.theme}><SettingsDirectory current={id} open={open} theme={props.theme} />{id === "profile" ? <SettingsExample theme={props.theme} title="Advanced settings preview">This editor changes the same profile draft as the forms. Invalid JSON or validation errors block saving. Device preferences and private connection credentials are separate. Custom CSS and actions are not executed as a preview.</SettingsExample> : null}<Component {...props} /></SettingsPresentation>; };
}
