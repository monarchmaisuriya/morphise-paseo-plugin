// Hover previews (Chat settings, Hover previews): a folded row's content in a floating box while the pointer rests on the row.
// Pointer previews use a movable/resizable web shell; touch uses an explicit long-press sheet.
import type { PluginTheme } from "@getpaseo/plugin";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { cannotHover } from "../../web";
import { usePrefs } from "../prefs";
import { attachPreview, previewControl } from "../web/hover-previews";
import { radius } from "../../../shared/design/tokens";
import { attachPreviewDrag } from "../web/preview-drag";

/** A row's hover state; `available` is whether the row has something to preview right now (it is folded and has content). */
export function useHoverPreview(available: boolean) {
  const { hoverPreviews, hoverDelay } = usePrefs();
  const enabled = available && hoverPreviews;
  const pointer = Platform.OS === "web" && !cannotHover();
  const [open, setOpen] = useState(false);
  const delay = useRef(hoverDelay);
  delay.current = hoverDelay;
  const [control] = useState(() => previewControl(() => delay.current * 1000, setOpen));
  const row = useRef<View>(null);
  useEffect(() => {
    if (!enabled) { control.dismiss(); setOpen(false); }
  }, [enabled, control]);
  useEffect(() => control.dismiss, [control]);
  return { row, control, touch: !pointer, open: enabled && open, longPress: () => { if (enabled) setOpen(true); }, enterRow: () => enabled && pointer && control.enterRow(), leaveRow: control.leaveRow, dismiss: () => { control.dismiss(); setOpen(false); } };
}

export type HoverPreviewState = ReturnType<typeof useHoverPreview>;

export function HoverPreview({ theme, hover, children }: { theme: PluginTheme; hover: HoverPreviewState; children: ReactNode }) {
  const box = useRef<View>(null);
  const handle = useRef<View>(null);
  const { row, control } = hover;
  // Before the browser paints, so the box never shows in the chat's flow.
  useLayoutEffect(() => hover.touch ? undefined : attachPreview(box.current, row.current, { enter: control.enterPreview, leave: control.leavePreview, dismiss: control.dismiss }), [row, control, hover.touch]);
  useLayoutEffect(() => hover.touch ? undefined : attachPreviewDrag(handle.current, box.current), [hover.touch]);
  const c = theme.colors;
  if (hover.touch) return <Modal transparent animationType="none" onRequestClose={hover.dismiss}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" }}><Pressable accessibilityRole="button" accessibilityLabel="Dismiss block preview" onPress={hover.dismiss} style={{ flex: 1 }} /><View style={{ maxHeight: "75%", padding: 16, gap: 12, backgroundColor: c.surface0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}><Pressable accessibilityRole="button" accessibilityLabel="Close block preview" onPress={hover.dismiss} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: c.foreground }}>Close preview</Text></Pressable><ScrollView>{children}</ScrollView></View></View></Modal>;
  return (
    <View ref={box} style={{ position: "absolute", padding: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface0 }}>
      <View ref={handle} style={{ minHeight: 28, justifyContent: "center", paddingBottom: 8 }}><Text style={{ color: c.foregroundMuted, fontSize: 12 }}>Drag preview · resize from corner</Text></View>
      {children}
    </View>
  );
}
