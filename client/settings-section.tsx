import type { PluginTheme } from "@getpaseo/plugin";
import { SettingsSection as HostSection, type SettingsSectionProps } from "@getpaseo/plugin/client/ui";
import { Children, createContext, isValidElement, type ReactNode, useContext, useState } from "react";
import { Pressable, Text, View } from "react-native";

const SettingsTheme = createContext<PluginTheme | null>(null);
export const SettingsPresentation = SettingsTheme.Provider;

const BEHAVIOR: Record<string, string> = {
  Workbench: "Preview: List groups entries vertically; Board uses status columns. Tabs stay at the top on phones. Startup choices select a view, not an action on tasks.",
  Activity: "Preview: turning the view on makes Activity available in Workbench. Counts come from supported local logs; this example reads no conversations.",
  Updates: "Preview: Check again reads the available version. Update deliberately installs it and reloads Morphise; the preview never installs anything.",
  "Session stats": "Preview: a sample session might show 12 turns, 25 tool calls and token counts. Enable the panel or desktop strip below; these are example readings, not this session's data.",
  "Your groups": "Preview: recent-first ordering moves the last-used group or project upward. Manual ordering remains available when the matching recent-first choice is off.",
  "Look on this device": "Preview: text size, indentation and branch lines affect this device's sidebar. Recent activity folds older entries under Show more; it does not archive or delete them.",
  "Sidebar tabs on this device": "Preview: visible tabs filter workspace states. All still includes every state. Renaming a tab changes its label, not its chosen states.",
  "Auto-archive": "Preview: a done workspace becomes eligible after the selected delay. Pinned workspaces and unsafe or unknown Git state stay protected. This example never archives anything.",
  Reminders: "Preview: a due reminder appears in the sidebar up to the row limit. Sound and notification choices apply when it becomes due; this preview makes no sound or permission request.",
  "Show in Paseo": "Preview: an allowed agent request can bring a view forward or fill an empty message box. It does not send the message. This example performs no navigation.",
  "Style layer": "Preview: the CSS below affects the live desktop/web interface only when enabled. Arbitrary CSS is never interpreted inside a settings example.",
  "Hidden parts": "Preview: matching Paseo test IDs are hidden by the enabled style layer. Empty or unknown IDs hide nothing; this example does not alter the page.",
  "New workspace presets": "Preview: selecting a preset fills the chosen isolation and metadata on the new workspace form. Creation still requires the normal submit action; this example creates nothing.",
  Prompts: "Preview: prompts are offered by title in the message box. Starred prompts sort first. Selecting a real prompt fills draft text; this example never inserts or sends it.",
  Commands: "Preview: a Run control appears only when enabled. Activation submits exact block text through the existing risk confirmation; this settings sample never runs a command.",
  "Custom instructions": "Preview: extra instructions are appended to an opted-in agent's Auto-fix request after Save instructions. They never override permissions or approval rules.",
  "Sidebar navigation": "Preview: App rail places navigation in a side column. Otherwise Stacked, Split rows and Tiles arrange the same entries. Existing shortcuts and destinations stay available.",
  "Workspace toolbar": "Preview: Empty keeps the background clear; Filled adds a shared surface behind the status dropdown and its neighboring buttons.",
  "Screen header": "Preview: the divider, visible buttons and top spacing change the workspace header. Hiding a button does not remove its shortcut or menu action.",
  "List and lanes": "Preview: Done and Archived use the chosen time window. Lane width affects desktop columns; phones show one lane. Sub-agent and empty-group choices determine which sample rows would be included.",
  Phone: "Preview: phone-specific choices override only the phone presentation; desktop settings stay stored.",
  Phones: "Preview: phone-specific choices override only the phone presentation; desktop settings stay stored.",
};

export function sectionChoices(children: ReactNode): { label: string; value: string }[] {
  const result: { label: string; value: string }[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<Record<string, unknown>>(child)) return;
    const props = child.props;
    if (props.secureTextEntry) return;
    if (typeof props.label === "string") {
      if (typeof props.value === "boolean") result.push({ label: props.label, value: props.value ? "On" : "Off" });
      else if (Array.isArray(props.options)) {
        const selected = props.options.find((option: { value: unknown; label: string }) => option.value === props.value);
        if (selected) result.push({ label: props.label, value: selected.label });
      }
    }
    if (props.children) result.push(...sectionChoices(props.children as ReactNode));
  });
  return result;
}

export function SettingsSection({ title, info, trailing, children, testID }: SettingsSectionProps) {
  const theme = useContext(SettingsTheme);
  const [showChoices, setShowChoices] = useState(false);
  if (!theme) return <HostSection title={title} info={info} trailing={trailing} testID={testID}>{children}</HostSection>;
  const choices = sectionChoices(children);
  const c = theme.colors;
  return <HostSection title={title} info={info} testID={testID} trailing={trailing}>
    {BEHAVIOR[title] ? <Text style={{ color: c.foregroundMuted, fontSize: 12, lineHeight: 18, paddingHorizontal: 12, paddingBottom: 10 }}>{BEHAVIOR[title]}</Text> : null}
    {choices.length ? <View style={{ paddingHorizontal: 12, paddingBottom: 10, gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Current choices for ${title}`} accessibilityState={{ expanded: showChoices }} onPress={() => setShowChoices(!showChoices)} style={{ minHeight: 32, justifyContent: "center" }}><Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{showChoices ? "Hide current choices" : `${choices.length} current choices · Show summary`}</Text></Pressable>
      {showChoices ? <View accessibilityLabel={`${title} current choices`} style={{ gap: 6 }}>{choices.map((choice, index) => <View key={`${choice.label}:${index}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Text style={{ color: c.foregroundMuted, fontSize: 12 }}>{choice.label}:</Text><Text style={{ color: c.foreground, fontSize: 12, flexShrink: 1 }}>{choice.value}</Text></View>)}</View> : null}
    </View> : null}
    {children}
  </HostSection>;
}

export function SettingsExample({ theme, title = "Behavior preview", children }: { theme: PluginTheme; title?: string; children: ReactNode }) {
  return <View accessibilityLabel={title} style={{ gap: 8, padding: 16, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8, backgroundColor: theme.colors.surface1, marginBottom: 12 }}><Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>{title}</Text><Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 18 }}>{children}</Text></View>;
}
