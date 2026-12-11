import type { RefObject } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon, IconButton, type Tokens } from "./ui/kit";

export function SidebarSectionHeader({ title, count, collapsed, toggle, anchor, next, menu, menuOpen, t }: { title: string; count: number; collapsed: boolean; toggle(): void; anchor?: RefObject<View | null>; next?: (() => void) | null; menu?: () => void; menuOpen?: boolean; t: Tokens }) {
  return <View ref={anchor} testID={`morphise-status-heading-${title.toLowerCase()}`} style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 8, marginTop: 12, marginBottom: 6, paddingHorizontal: 8, minHeight: t.compact ? 48 : 42, borderRadius: 12, backgroundColor: t.c.surface1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} items`} accessibilityState={{ expanded: !collapsed }} onPress={toggle} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: t.compact ? 48 : 42, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}>
      <Text numberOfLines={1} style={{ color: t.c.foreground, fontSize: 13, fontWeight: "600", flexShrink: 1 }}>{title}</Text>
      <Text style={{ color: t.c.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>{count}</Text>
      <View style={{ flex: 1 }} />
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={14} color={t.c.foregroundMuted} />
    </Pressable>
    {next !== undefined ? <IconButton t={t} icon="SkipForward" label="Open the next one that needs you" disabled={!next} onPress={() => next?.()} /> : null}
    {menu ? <IconButton t={t} icon="Ellipsis" label={`${title} grouping, sorting and filters`} selected={!!menuOpen} onPress={menu} /> : null}
  </View>;
}
