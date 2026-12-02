import { openExternalUrl } from "@getpaseo/plugin/client";
import type { ReactNode } from "react";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon, IconButton, type Tokens } from "./ui/kit";
import { ServiceIcon } from "./task-icons";

export interface ListStatus { label: string; icon: string; color?: string; }
export function StatusCell({ t, value, width }: { t: Tokens; value: ListStatus; width?: number }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 5, ...(width ? { width, flexShrink: 0 } : {}) }} accessibilityLabel={value.label}>
    <Icon name={value.icon} size={13} color={value.color ?? t.c.foregroundMuted} />
    <Text style={[t.text.meta, { color: value.color ?? t.c.foregroundMuted, flexShrink: 1 }]} numberOfLines={1}>{value.label}</Text>
  </View>;
}

// One row owns link and action geometry. The ellipsis is a sibling, never a nested interactive child of the link.
export function RemoteListRow({ t, title, subtitle, url, spoken, icon, service, color, statuses = [], updated, action, open, children, testID }: { t: Tokens; title: string; subtitle: string; url: string | null; spoken: string; icon: string; service?: "github" | "jira"; color?: string; statuses?: ListStatus[]; updated?: string; action?: { label: string; run(): void }; open?(): void; children?: ReactNode; testID?: string }) {
  const [hovered, setHovered] = useState(false);
  const [width, setWidth] = useState(0);
  const columns = width >= 900 && !t.compact;
  const narrow = t.compact || width > 0 && width < 540;
  return <View testID={testID} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)} style={{ flexDirection: "row", alignItems: "center", minWidth: 0, borderBottomWidth: 1, borderColor: t.c.border, backgroundColor: hovered ? t.c.surface1 : "transparent", paddingRight: 8 }}>
    <Pressable disabled={!url && !open} accessibilityRole={open ? "button" : url ? "link" : "text"} accessibilityLabel={spoken} onPress={() => { if (open) open(); else if (url) void openExternalUrl(url); }} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", paddingVertical: t.compact ? 12 : 10, paddingLeft: 12, paddingRight: 8, gap: 10, minHeight: t.compact ? 76 : 64 }}>
      <View style={{ width: 18, alignSelf: "flex-start", paddingTop: 2 }}><Icon name={icon} size={16} color={color ?? t.c.foregroundMuted} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={[t.text.row, { fontWeight: "500", lineHeight: 20 }]} numberOfLines={narrow ? 2 : 1}>{title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5, minWidth: 0 }}>{service ? <ServiceIcon service={service} size={11} color={t.c.foregroundMuted} /> : null}<Text style={[t.text.meta, { lineHeight: 16, flexShrink: 1 }]} numberOfLines={1}>{subtitle}</Text></View>
        {!columns && statuses.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 5, paddingTop: 2 }}>{statuses.map((value, index) => <StatusCell key={index} t={t} value={value} />)}</View> : null}
        {updated && narrow ? <Text style={[t.text.meta, { fontSize: 11 }]}>{updated}</Text> : null}
        {children}
      </View>
      {columns ? <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginLeft: 16 }}>{statuses.map((value, index) => <StatusCell key={index} t={t} value={value} width={index === 1 ? 140 : 112} />)}</View> : null}
      {updated && !narrow ? <Text style={[t.text.meta, { width: 64, textAlign: "right", flexShrink: 0, marginLeft: 8 }]} numberOfLines={1}>{updated}</Text> : null}
    </Pressable>
    {action ? <IconButton t={t} icon="Ellipsis" label={action.label} onPress={action.run} /> : null}
  </View>;
}

export function ListHeading({ t, children }: { t: Tokens; children: ReactNode }) {
  return <View style={{ minHeight: 36, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 8 }}><Text style={[t.text.label, { fontWeight: "600", fontSize: 12 }]}>{children}</Text></View>;
}
