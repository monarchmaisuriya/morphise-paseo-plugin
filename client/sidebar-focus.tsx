import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { FOCUS_TABS, focusSelections, type FocusTab } from "../shared/sidebar-focus";
import type { ViewState } from "../shared/view-state";
import { Dropdown, Icon, type Tokens } from "./ui/kit";
import { usePrefs } from "./polish/prefs";

export function SidebarFocusDropdown({ state, counts, selectedCount, select, t }: { state: ViewState; counts: Record<FocusTab, number>; selectedCount: number; select(tab: FocusTab): void; t: Tokens }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<View>(null);
  const filled = usePrefs().sidebarToolbarFill === "filled";
  if (!state.focusTabsEnabled) return null;
  const selected = focusSelections(state);
  const label = (key: FocusTab) => `${state.focusTabs[key].label}${state.focusTabCounts && counts[key] > 0 ? ` · ${counts[key]}` : ""}`;
  const title = `${selected.map((key) => state.focusTabs[key].label).join(" + ")}${state.focusTabCounts && selectedCount > 0 ? ` · ${selectedCount}` : ""}`;
  return <View style={{ flex: 1, minWidth: 0 }}>
    <Pressable ref={anchor} accessibilityRole="button" accessibilityLabel={`Sidebar status: ${title}`} aria-expanded={open} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ height: t.control, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 10, borderRadius: t.radius.control, borderWidth: 1, borderColor: t.c.border, backgroundColor: filled ? open ? t.c.surface2 : t.c.surface1 : "transparent" }}>
      <Text numberOfLines={1} style={{ flexShrink: 1, color: t.c.foreground, fontSize: 12 }}>{title}</Text>
      <Icon name="ChevronDown" size={14} color={t.c.foregroundMuted} />
    </Pressable>
    <Dropdown t={t} open={open} onClose={() => setOpen(false)} anchor={anchor} width={240}>
      {FOCUS_TABS.filter((key) => state.focusTabs[key].enabled).map((key, index) => <View key={key} style={{ paddingVertical: 2 }}>
        {index === 1 && state.focusTabs.all.enabled ? <View style={{ height: 1, backgroundColor: t.c.border, marginHorizontal: 8, marginVertical: 4 }} /> : null}
        <FocusOption t={t} tab={key} label={state.focusTabs[key].label} accessibilityLabel={label(key)} count={state.focusTabCounts ? counts[key] : null} checked={selected.includes(key)} onPress={() => { select(key); if (key === "all") setOpen(false); }} />
      </View>)}
    </Dropdown>
  </View>;
}

export function FocusOption({ t, tab, label, accessibilityLabel, count, checked, onPress }: { t: Tokens; tab: FocusTab; label: string; accessibilityLabel: string; count: number | null; checked: boolean; onPress(): void }) {
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityRole={tab === "all" ? "menuitem" : "checkbox"} accessibilityLabel={accessibilityLabel} aria-checked={tab === "all" ? undefined : checked} accessibilityState={tab === "all" ? undefined : { checked }} onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} style={({ pressed }) => ({ minHeight: t.compact ? 44 : 36, paddingHorizontal: 10, gap: 10, flexDirection: "row", alignItems: "center", borderRadius: t.radius.control, backgroundColor: hovered || pressed || checked ? t.c.surface2 : "transparent" })}>
    <Icon name={tab === "all" ? checked ? "CircleCheck" : "Circle" : checked ? "SquareCheck" : "Square"} size={16} color={checked ? t.c.accent : t.c.foregroundMuted} />
    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: t.c.foreground, fontSize: 14, fontWeight: checked ? "500" : "400" }}>{label}</Text>
    {count !== null ? <Text style={{ minWidth: 24, textAlign: "right", color: t.c.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>{count}</Text> : null}
  </Pressable>;
}
