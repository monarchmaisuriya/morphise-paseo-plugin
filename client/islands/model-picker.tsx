// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): client/model-picker.tsx
import type { PluginHostProps } from "@getpaseo/plugin/client";
import { ProviderIcon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { Icon } from "../ui/kit";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type TextInput as NativeTextInput, Pressable, type PressableStateCallbackType, Text, View } from "react-native";

type Theme = PluginHostProps["theme"];
type PressState = PressableStateCallbackType & { hovered?: boolean };

export interface PickerModel {
  id: string;
  label: string;
  description: string | null;
  legacy: boolean;
}
export interface PickerProvider {
  id: string;
  label: string;
  models: PickerModel[];
}

interface Row {
  key: string;
  provider: PickerProvider;
  model: PickerModel;
}

/**
 * A copy of Paseo's desktop model picker (components/model-browser-panes.tsx), which plugins cannot
 * embed: a search field on top, providers on the left, the chosen provider's models on the right
 * with older models folded away, and one flat list while searching. Paseo's agent profiles are not
 * available to plugins, so that rail entry is left out.
 *
 * Keys: type to search, ↑↓ move, ←→ switch provider, Enter picks. Escape is the dialog's (see store).
 */
export function ModelPicker({
  theme,
  providers,
  selected,
  onSelect,
  style,
}: {
  theme: Theme;
  providers: PickerProvider[];
  selected: { provider: string; model: string } | null;
  onSelect(provider: string, model: string): void;
  style?: object;
}) {
  const c = theme.colors;
  const s = useMemo(() => styles(theme), [theme]);
  const searchRef = useRef<NativeTextInput>(null);
  const [query, setQuery] = useState("");
  const [railId, setRailId] = useState(selected?.provider ?? providers[0]?.id ?? "");
  const [olderOpen, setOlderOpen] = useState<Record<string, boolean>>({});
  const [activeKey, setActiveKey] = useState<string | null>(selected ? `${selected.provider}/${selected.model}` : null);

  useEffect(() => {
    const id = setTimeout(() => searchRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, []);

  const q = query.trim().toLowerCase();
  const rail = providers.find((p) => p.id === railId) ?? providers[0] ?? null;

  // The rows on screen, in order, so the arrow keys walk what the user sees.
  const rows: Row[] = useMemo(() => {
    if (q) {
      return providers.flatMap((provider) =>
        provider.models
          .filter((m) => `${m.label} ${m.id} ${provider.label} ${m.description ?? ""}`.toLowerCase().includes(q))
          .map((model) => ({ key: `${provider.id}/${model.id}`, provider, model })),
      );
    }
    if (!rail) return [];
    const current = rail.models.filter((m) => !m.legacy);
    const older = rail.models.filter((m) => m.legacy);
    const visible = olderOpen[rail.id] ? [...current, ...older] : current;
    return visible.map((model) => ({ key: `${rail.id}/${model.id}`, provider: rail, model }));
  }, [q, providers, rail, olderOpen]);

  const olderCount = !q && rail ? rail.models.filter((m) => m.legacy).length : 0;
  const active = rows.find((r) => r.key === activeKey) ?? rows[0] ?? null;

  const move = (delta: number) => {
    if (rows.length === 0) return;
    const index = active ? rows.indexOf(active) : -1;
    setActiveKey(rows[(index + delta + rows.length) % rows.length].key);
  };
  const switchProvider = (delta: number) => {
    if (q || providers.length === 0) return;
    const index = Math.max(0, providers.findIndex((p) => p.id === rail?.id));
    const next = providers[(index + delta + providers.length) % providers.length];
    setRailId(next.id);
    setActiveKey(null);
  };
  const onKeyPress = (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
    const { key } = e.nativeEvent;
    if (key === "ArrowDown" || key === "ArrowUp") {
      e.preventDefault?.();
      move(key === "ArrowDown" ? 1 : -1);
    } else if ((key === "ArrowRight" || key === "ArrowLeft") && !q) {
      e.preventDefault?.();
      switchProvider(key === "ArrowRight" ? 1 : -1);
    } else if (key === "Enter") {
      e.preventDefault?.();
      if (active) onSelect(active.provider.id, active.model.id);
    }
  };

  const modelRow = (row: Row, showProvider: boolean) => {
    const isActive = row.key === active?.key;
    const isSelected = selected?.provider === row.provider.id && selected.model === row.model.id;
    const detail = [showProvider ? row.provider.label : null, row.model.description].filter(Boolean).join(" · ");
    return (
      <Pressable
        key={row.key}
        accessibilityRole="menuitem"
        accessibilityLabel={`${row.model.label}${showProvider ? `, ${row.provider.label}` : ""}`}
        accessibilityState={{ selected: isSelected }}
        onPress={() => onSelect(row.provider.id, row.model.id)}
        onHoverIn={() => setActiveKey(row.key)}
        style={(state: PressState) => [s.row, (isActive || state.pressed) && { backgroundColor: c.surface2 }]}
      >
        <ProviderIcon provider={row.provider.id} size={14} color={c.foreground} />
        <Text style={[s.rowLabel, isSelected && s.rowLabelSelected]} numberOfLines={1}>
          {row.model.label}
        </Text>
        {row.model.legacy && showProvider ? (
          <View style={s.tag}>
            <Text style={s.tagText}>Older</Text>
          </View>
        ) : null}
        {detail ? (
          <Text style={s.rowDetail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
        {isSelected ? <Icon name="Check" size={13} color={c.foregroundMuted} /> : null}
      </Pressable>
    );
  };

  let body: ReactNode;
  if (providers.length === 0) {
    body = <Text style={[s.rowDetail, s.empty]}>No providers are ready on this host.</Text>;
  } else if (q) {
    body = (
      <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={s.section}>Models</Text>
        {rows.length > 0 ? rows.map((row) => modelRow(row, true)) : <Text style={[s.rowDetail, s.empty]}>No models match.</Text>}
      </ScrollView>
    );
  } else {
    body = (
      <View style={s.panes}>
        <ScrollView style={s.rail} contentContainerStyle={s.railContent} keyboardShouldPersistTaps="handled">
          {providers.map((provider) => {
            const on = provider.id === rail?.id;
            return (
              <Pressable
                key={provider.id}
                accessibilityRole="tab"
                accessibilityLabel={provider.label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setRailId(provider.id);
                  setActiveKey(null);
                  searchRef.current?.focus();
                }}
                style={(state: PressState) => [s.railRow, (on || state.hovered) && { backgroundColor: on ? c.surface2 : c.surface1 }]}
              >
                <ProviderIcon provider={provider.id} size={14} color={c.foreground} />
                <Text style={s.railLabel} numberOfLines={1}>
                  {provider.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={s.listPane}>
          <View style={s.paneHeader}>
            <Text style={s.paneTitle} numberOfLines={1}>
              {rail?.label}
            </Text>
          </View>
          <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled">
            {rows.map((row) => modelRow(row, false))}
            {olderCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${olderOpen[rail!.id] ? "Hide" : "Show"} older models`}
                onPress={() => {
                  setOlderOpen((open) => ({ ...open, [rail!.id]: !open[rail!.id] }));
                  searchRef.current?.focus();
                }}
                style={(state: PressState) => [s.row, state.hovered && { backgroundColor: c.surface1 }]}
              >
                <Icon name={olderOpen[rail!.id] ? "ChevronDown" : "ChevronRight"} size={13} color={c.foregroundMuted} />
                <Text style={s.foldLabel}>Older models ({olderCount})</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    );
  }

  return (
    <View style={[s.root, style]}>
      <View style={s.header}>
        <Icon name="Search" size={14} color={c.foregroundMuted} />
        <TextInput
          ref={searchRef}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setActiveKey(null);
          }}
          onKeyPress={onKeyPress as never}
          placeholder="Search models..."
          placeholderTextColor={c.foregroundMuted}
          style={s.search}
          accessibilityLabel="Search models"
        />
      </View>
      {body}
    </View>
  );
}

// Sizes follow Paseo's picker: 558 x 390, a 192px provider rail, 36px pane header.
function styles(theme: Theme) {
  const c = theme.colors;
  const sm = theme.fontSize?.sm ?? 12;
  const base = theme.fontSize?.base ?? 14;
  return {
    root: {
      width: 558,
      maxWidth: "100%",
      height: 390,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface0,
      overflow: "hidden",
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 8 },
      elevation: 16,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 48,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    search: { flex: 1, minWidth: 0, color: c.foreground, fontSize: base, outlineStyle: "none", outlineWidth: 0 },
    panes: { flex: 1, minHeight: 0, flexDirection: "row" },
    rail: { width: 192, flexGrow: 0, flexShrink: 0, borderRightWidth: 1, borderRightColor: c.border },
    railContent: { paddingVertical: 4 },
    railRow: { flexDirection: "row", alignItems: "center", gap: 10, height: 36, paddingHorizontal: 12 },
    railLabel: { flex: 1, minWidth: 0, color: c.foreground, fontSize: base },
    listPane: { flex: 1, minWidth: 0, minHeight: 0 },
    paneHeader: { height: 36, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 4 },
    paneTitle: { flex: 1, minWidth: 0, fontSize: sm, fontWeight: "500", color: c.foreground },
    scroll: { flex: 1 },
    section: { fontSize: sm, color: c.foregroundMuted, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
    row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36, paddingHorizontal: 12 },
    rowLabel: { flexShrink: 0, maxWidth: "60%", color: c.foreground, fontSize: base },
    rowLabelSelected: { fontWeight: "600" },
    rowDetail: { flex: 1, minWidth: 0, color: c.foregroundMuted, fontSize: sm },
    tag: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: c.surface2 },
    tagText: { fontSize: sm - 1, color: c.foregroundMuted },
    foldLabel: { color: c.foregroundMuted, fontSize: base },
    empty: { padding: 16 },
  } as unknown as Record<string, never>;
}
