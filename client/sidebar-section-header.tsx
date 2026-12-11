import type { RefObject } from "react";
import { type GestureResponderHandlers, Pressable, Text, View } from "react-native";
import { SectionCount, SectionTitle } from "./sidebar-accordion";
import { Icon, IconButton, type Tokens } from "./ui/kit";

// The same card as the Bots, Quick Chats and Reminders headers: 36px (44px on touch), 8px corners, a chevron on the left
// and the count in a pill beside the title, then an optional muted summary. No state icon or state colour: each row already shows its own.
export function SidebarSectionHeader({ title, count, detail, collapsed, toggle, anchor, next, menu, menuOpen, drag, onLongPress, t }: { title: string; count: number; detail?: string | null; collapsed: boolean; toggle(): void; anchor?: RefObject<View | null>; next?: (() => void) | null; menu?: () => void; menuOpen?: boolean; drag?: GestureResponderHandlers; onLongPress?: () => void; t: Tokens }) {
  const height = t.compact ? 44 : 36;
  return <View ref={anchor} testID={`morphise-status-heading-${title.toLowerCase()}`} {...drag} style={{ flexDirection: "row", alignItems: "center", gap: 2, marginHorizontal: 8, marginBottom: 4, paddingHorizontal: 4, height, borderRadius: 8, backgroundColor: t.c.surface1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} items`} accessibilityState={{ expanded: !collapsed }} onPress={toggle} onLongPress={onLongPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, height, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={t.c.foregroundMuted} />
      <View style={{ flexShrink: 0 }}><SectionTitle t={t} title={title} /></View>
      <SectionCount t={t} count={count} />
      {/* Muted, one line, and the first thing to shorten on a narrow sidebar; the title and count always stay whole. */}
      {detail ? <Text testID={`morphise-status-detail-${title.toLowerCase()}`} numberOfLines={1} style={{ flexShrink: 1, minWidth: 0, marginLeft: 2, color: t.c.foregroundMuted, opacity: 0.8, fontSize: 11 }}>{detail}</Text> : null}
    </Pressable>
    {next !== undefined ? <IconButton t={t} size="sm" icon="SkipForward" label="Open the next one that needs you" disabled={!next} onPress={() => next?.()} /> : null}
    {menu ? <IconButton t={t} size="sm" icon="Ellipsis" label={`${title} grouping, sorting and filters`} selected={!!menuOpen} onPress={menu} /> : null}
  </View>;
}
