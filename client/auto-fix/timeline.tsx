// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { ExternalLink } from "@getpaseo/plugin/client/ui";
import { Icon } from "../ui/kit";
import { Text, View } from "react-native";
import type { TimelineData } from "../../shared/auto-fix/timeline";
export function AutofixEventCard({ item, theme, layout }: PluginTimelineItemProps<TimelineData>) {
  const { event, action, summary, prUrl } = item.data;
  const color = action === "paused" ? theme.colors.statusWarning : event.kind === "checks_passed" || event.kind === "merged" ? theme.colors.statusSuccess : theme.colors.foregroundMuted;
  return <View accessible accessibilityLabel={`Auto-fix: ${summary}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: layout.compact ? 8 : 12, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
    <Icon name={action === "paused" ? "CirclePause" : "Wrench"} size={16} color={color} />
    <View style={{ flex: 1, gap: 2 }}><Text style={{ color: theme.colors.foreground, fontSize: 13 }}>{summary}</Text><Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>Auto-fix: {action}</Text></View>
    {prUrl ? <ExternalLink href={prUrl} accessibilityLabel="Open pull request on GitHub">Pull request</ExternalLink> : null}
  </View>;
}
