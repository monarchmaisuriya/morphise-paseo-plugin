import type { RefObject } from "react";
import { type GestureResponderHandlers, Pressable, View } from "react-native";
import { SectionCount, SectionTitle } from "./sidebar-accordion";
import { Icon, IconButton, type Tokens } from "./ui/kit";

// The same card as the Bots, Quick Chats and Reminders headers: 36px (44px on touch), 8px corners, a chevron on the left
// and the count in a pill beside the title. No state icon or state colour: each row already shows its own.
export function SidebarSectionHeader({ title, count, collapsed, toggle, anchor, next, menu, menuOpen, drag, onLongPress, t }: { title: string; count: number; collapsed: boolean; toggle(): void; anchor?: RefObject<View | null>; next?: (() => void) | null; menu?: () => void; menuOpen?: boolean; drag?: GestureResponderHandlers; onLongPress?: () => void; t: Tokens }) {
  const height = t.compact ? 44 : 36;
  return <View ref={anchor} testID={`morphise-status-heading-${title.toLowerCase()}`} {...drag} style={{ flexDirection: "row", alignItems: "center", gap: 2, marginHorizontal: 8, marginBottom: 4, paddingHorizontal: 4, height, borderRadius: 8, backgroundColor: t.c.surface1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} ${title}, ${count} items`} accessibilityState={{ expanded: !collapsed }} onPress={toggle} onLongPress={onLongPress} style={({ pressed }) => ({ flex: 1, minWidth: 0, height, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={t.c.foregroundMuted} />
      <SectionTitle t={t} title={title} />
      <SectionCount t={t} count={count} />
    </Pressable>
    {next !== undefined ? <IconButton t={t} size="sm" icon="SkipForward" label="Open the next one that needs you" disabled={!next} onPress={() => next?.()} /> : null}
    {menu ? <IconButton t={t} size="sm" icon="Ellipsis" label={`${title} grouping, sorting and filters`} selected={!!menuOpen} onPress={menu} /> : null}
  </View>;
}
