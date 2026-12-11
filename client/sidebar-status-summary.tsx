import { Pressable, Text, View } from "react-native";
import type { statusLayoutSummary } from "../shared/sidebar-status-layout";
import { IconButton, type Tokens } from "./ui/kit";
import { statusColor, withAlpha } from "./ui/hues";
import { SidebarStatusMark } from "./sidebar-status-mark";

export function SidebarStatusSummary({ counts, selected, select, next, settings, t }: { counts: ReturnType<typeof statusLayoutSummary>; selected: string | null; select(id: "awaiting" | "ongoing" | "completed"): void; next: (() => void) | null; settings(): void; t: Tokens }) {
  const groups = ([{ id: "ongoing", label: "ongoing", indicator: "running" }, { id: "awaiting", label: "need you", indicator: "needs_input" }, { id: "completed", label: "completed", indicator: "done" }] as const).map((group) => ({ ...group, color: statusColor(t.c, group.indicator) }));
  return <View testID="morphise-status-summary" style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {groups.map(({ id, label, indicator, color }) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${counts[id]} ${label}; ${selected === id ? "show all" : `filter ${label}`}`} accessibilityState={{ selected: selected === id }} onPress={() => select(id)} style={({ pressed }) => ({ minHeight: t.compact ? 44 : 36, paddingHorizontal: id === "awaiting" ? 6 : 2, borderRadius: 8, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: pressed || selected === id ? withAlpha(color, 0.14) ?? t.c.surface2 : "transparent" })}>
        <SidebarStatusMark indicator={indicator} colors={t.c} /><Text numberOfLines={1} style={{ fontSize: 13, color: id === "awaiting" ? t.c.statusWarning : t.c.foregroundMuted, fontWeight: id === "awaiting" ? "600" : "400", fontVariant: ["tabular-nums"] }}>{counts[id]}{id === "awaiting" ? " need you" : ""}</Text>
      </Pressable>)}
      <View style={{ flex: 1 }} />
      <IconButton t={t} icon="SkipForward" label="Open the next one that needs you" disabled={!next} onPress={() => next?.()} />
      <IconButton t={t} icon="Ellipsis" label="Customize sidebar design and sections" onPress={settings} />
    </View>
    <View accessibilityLabel={`${counts.ongoing} ongoing, ${counts.awaiting} awaiting, ${counts.completed} completed`} style={{ flexDirection: "row", height: 3, gap: 2, borderRadius: 2, overflow: "hidden", backgroundColor: t.c.surface2 }}>
      {groups.map(({ id, color }) => counts[id] > 0 ? <View key={id} style={{ flex: counts[id], backgroundColor: color, opacity: id === "completed" ? 0.45 : 1 }} /> : null)}
    </View>
  </View>;
}
