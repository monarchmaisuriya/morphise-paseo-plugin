// The pieces every Activities block is made of: a framed block that folds, a row, and text written in Markdown.
import { useState } from "react";
import { Pressable, type StyleProp, Text, type TextStyle, View } from "react-native";
import { inlineParts } from "../shared/markdown-text";
import { Prose } from "./polish/rows/prose";
import { Button, Icon, type Tokens, useHover } from "./ui/kit";

/** Width of a row's leading icon and the gap after it: what sits under a row's text starts there. */
export const ICON = 14;
export const indent = (t: Tokens) => ICON + t.space.sm;

/** One line (or a few) of Markdown: bold, code and link names drawn, no marks shown. */
export function RichText({ t, text, style, numberOfLines, selectable, before = "" }: { t: Tokens; text: string; style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean; before?: string }) {
  const parts = inlineParts(text);
  return (
    <Text selectable={selectable} numberOfLines={numberOfLines} style={[t.text.body, style]}>
      {before}{parts.map((part, index) => (part.bold || part.code ? <Text key={index} style={[part.bold && { fontWeight: "600" }, part.code && { fontFamily: "monospace", backgroundColor: t.c.surface2 }]}>{part.text}</Text> : part.text))}
    </Text>
  );
}

const LONG_LINES = 8, LONG_TEXT = 420, FOLDED_HEIGHT = 168;
/** Markdown drawn as in a reply; a long one is cut short until it is opened. */
export function Excerpt({ t, text, name }: { t: Tokens; text: string; name: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG_TEXT || text.split("\n").length > LONG_LINES;
  return (
    <View style={{ gap: t.space.xs }}>
      <View style={long && !open ? { maxHeight: FOLDED_HEIGHT, overflow: "hidden" } : null}><Prose text={text} /></View>
      {long ? <TextButton t={t} icon={open ? "ChevronUp" : "ChevronDown"} label={open ? "Show less" : "Show more"} accessibilityLabel={`${open ? "Show less" : "Show more"} of ${name}`} onPress={() => setOpen(!open)} /> : null}
    </View>
  );
}

/** A quiet button whose words line up with the text above it, not its padding. */
export function TextButton({ t, icon, label, accessibilityLabel, disabled, onPress }: { t: Tokens; icon?: string; label: string; accessibilityLabel?: string; disabled?: boolean; onPress(): void }) {
  return <View style={{ flexDirection: "row", marginLeft: -t.space.sm - 1 }}><Button t={t} size="sm" variant="ghost" icon={icon} label={label} accessibilityLabel={accessibilityLabel} disabled={disabled} onPress={onPress} /></View>;
}

/** A block's frame: a hairline on the panel's own background. */
export function Frame({ t, tone, children }: { t: Tokens; tone?: string; children: React.ReactNode }) {
  return <View style={{ borderWidth: 1, borderColor: tone ?? t.c.border, borderRadius: t.radius.card }}>{children}</View>;
}

const heading = (t: Tokens) => ({ flexDirection: "row" as const, alignItems: "center" as const, gap: t.space.sm, minHeight: t.compact ? 44 : 36, paddingHorizontal: t.space.md });
const inside = (t: Tokens, gap: number) => ({ gap, paddingHorizontal: t.space.md, paddingBottom: t.space.md });

/** A block that always shows. */
export function Section({ t, icon, title, tone, gap = 0, children }: { t: Tokens; icon: string; title: string; tone?: string; gap?: number; children: React.ReactNode }) {
  return (
    <Frame t={t} tone={tone}>
      <View style={heading(t)}><Icon name={icon} size={ICON} color={tone ?? t.c.foregroundMuted} /><Text accessibilityRole="header" style={[t.text.heading, { flex: 1 }]}>{title}</Text></View>
      <View style={inside(t, gap)}>{children}</View>
    </Frame>
  );
}

// A block with a header that folds it: a title and a short summary. It opens or folds by itself as the chat moves on,
// until a person chooses.
export function Group({ t, icon, title, summary, defaultOpen = true, gap = 0, children }: { t: Tokens; icon: string; title: string; summary?: string | number | null; defaultOpen?: boolean; gap?: number; children: React.ReactNode }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const hover = useHover();
  const open = choice ?? defaultOpen;
  return (
    <Frame t={t}>
      <View accessibilityRole="header">
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={[`${open ? "Hide" : "Show"} ${title}`, summary].filter(Boolean).join(", ")} onPress={() => setChoice(!open)} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
          style={({ pressed }) => [heading(t), { borderRadius: t.radius.card - 1, backgroundColor: hover.hovered || pressed ? t.c.surface1 : "transparent" }]}>
          <Icon name={icon} size={ICON} color={t.c.foregroundMuted} />
          <Text style={t.text.heading}>{title}</Text>
          <Text numberOfLines={1} style={[t.text.meta, { flex: 1, textAlign: "right" }]}>{summary ?? ""}</Text>
          <Icon name={open ? "ChevronDown" : "ChevronRight"} size={ICON} color={t.c.foregroundMuted} />
        </Pressable>
      </View>
      {open ? <View style={inside(t, gap)}>{children}</View> : null}
    </Frame>
  );
}

/** One line of a block. A row that does something shows it under the pointer, over the block's full inner width. */
export function Row({ t, children, onPress, label, expanded, top = false }: { t: Tokens; children: React.ReactNode; onPress?: () => void; label?: string; expanded?: boolean; top?: boolean }) {
  const hover = useHover();
  const line = { flexDirection: "row" as const, alignItems: top ? "flex-start" as const : "center" as const, gap: t.space.sm, minHeight: t.compact ? 44 : 28, paddingVertical: top ? 6 : 4 };
  if (!onPress) return <View style={line}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
      style={({ pressed }) => [line, { flexShrink: 1, marginHorizontal: -t.space.xs, paddingHorizontal: t.space.xs, borderRadius: t.radius.control, backgroundColor: hover.hovered || pressed ? t.c.surface1 : "transparent" }]}>
      {children}
    </Pressable>
  );
}

/** Keeps a small icon on the first line of a row whose text runs over several. */
export const FirstLine = ({ t, children }: { t: Tokens; children: React.ReactNode }) => <View style={{ height: t.text.body.lineHeight, justifyContent: "center" }}>{children}</View>;
