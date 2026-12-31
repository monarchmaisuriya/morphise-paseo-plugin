// The pieces every Activities block is made of: a framed block that folds, a row, and text written in Markdown.
import { useState } from "react";
import { Platform, Pressable, type StyleProp, Text, type TextStyle, View } from "react-native";
import { inlineParts } from "../shared/markdown-text";
import { CardArrows, CardHandle, CardPlace, type MovableCard, useMovableCard } from "./activities-cards";
import { FoldArrow, Pill, Reveal, useHoverFade } from "./activities-look";
import { Prose } from "./polish/rows/prose";
import { isDarkSurface, withAlpha } from "./ui/hues";
import { Button, Icon, type Tokens, useHover } from "./ui/kit";

/** Width of a row's leading icon and the gap after it: what sits under a row's text starts there. */
export const ICON = 14;
export const indent = (t: Tokens) => ICON + t.space.sm;

// The sidebar and a tab have different backgrounds, and in dark themes a tab's is the theme's own next gray. A tint of
// the text colour is a step off whichever is behind it. Light themes take half, which keeps muted text readable on it.
const shade = (t: Tokens, alpha: number) => withAlpha(t.c.foreground, isDarkSurface(t.c.surface0) ? alpha : alpha / 2) ?? t.c.surface2;
/** Colours of a card, of a row in it under the pointer, of a mark (code, a bar's empty part) and of a thin line on it. */
export const surface = { card: (t: Tokens) => shade(t, 0.08), hover: (t: Tokens) => shade(t, 0.06), mark: (t: Tokens) => shade(t, 0.12), line: (t: Tokens) => shade(t, 0.24) };

/** One line (or a few) of Markdown: bold, code and link names drawn, no marks shown. */
/** Activities text is 1 px under the app's, so a narrow side panel holds more. */
export const ACTIVITIES_TEXT_STEP = 1;

export function RichText({ t, text, style, numberOfLines, selectable, before = "" }: { t: Tokens; text: string; style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean; before?: string }) {
  const parts = inlineParts(text);
  return (
    <Text selectable={selectable} numberOfLines={numberOfLines} style={[t.text.body, style]}>
      {before}{parts.map((part, index) => (part.bold || part.code ? <Text key={index} style={[part.bold && { fontWeight: "600" }, part.code && { fontFamily: "monospace", fontSize: t.size("code"), backgroundColor: surface.mark(t) }]}>{part.text}</Text> : part.text))}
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
  const hover = useHover();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
    style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: t.space.xs, minHeight: t.compact ? 44 : 24, minWidth: t.compact ? 44 : 24, paddingHorizontal: t.space.xs, marginLeft: -t.space.xs, borderRadius: t.radius.control, backgroundColor: hover.hovered || pressed ? surface.hover(t) : "transparent", opacity: disabled ? 0.4 : 1 })}>
    {icon ? <Icon name={icon} size={12} color={t.c.foregroundMuted} /> : null}
    <Text style={[t.text.meta, { flexShrink: 1, fontWeight: "400" }]}>{label}</Text>
  </Pressable>;
}

/** A button on a card: its outline shows on the card's gray, where the plain one's does not. A picked one is brighter. */
export function CardButton(props: Omit<Parameters<typeof Button>[0], "size" | "style">) {
  const plain = !props.variant || props.variant === "secondary";
  return <Button {...props} size="sm" style={props.checked ? { borderColor: props.t.c.foreground, backgroundColor: surface.mark(props.t) } : plain ? { borderColor: surface.line(props.t) } : undefined} />;
}

/** A block's card: a gray a step off the panel's background, with no line around it. */
function Frame({ t, card, children }: { t: Tokens; card: MovableCard | null; children: React.ReactNode }) {
  return <CardPlace t={t} card={card}><View style={{ borderWidth: 1, borderColor: "transparent", borderRadius: t.radius.panel, backgroundColor: surface.card(t), overflow: "hidden" }}>{children}</View></CardPlace>;
}

// A card's title is quiet, in the muted text colour, so what the card says leads and no two cards shout at once.
const cardTitle = (t: Tokens) => ({ color: t.c.foregroundMuted, fontSize: t.text.body.fontSize, fontWeight: "500" as const });

// A card cuts off what is drawn outside it, so its header shows the keyboard's focus ring inside itself.
const RING_INSIDE = (Platform.OS === "web" ? { outlineOffset: -2 } : null) as object | null;
const heading = (t: Tokens) => ({ flexDirection: "row" as const, alignItems: "center" as const, gap: t.space.sm, minHeight: t.compact ? 48 : 40, paddingHorizontal: t.space.md });
// While cards are arranged only their headers show; what is open in them is kept.
const inside = (t: Tokens, gap: number, card: MovableCard | null) => ({ gap, paddingHorizontal: t.space.md, paddingBottom: t.space.md, display: card?.arranging ? "none" as const : "flex" as const });

// A header with nothing to press but its buttons: the card's icon and title, then `action`. `tone` colours the icon and the title.
function PlainHeader({ t, icon, title, tone, card, action }: { t: Tokens; icon: string; title: string; tone?: string; card: MovableCard | null; action?: React.ReactNode }) {
  return (
    <View style={heading(t)}>
      <CardHandle card={card}>{(hovered) => <><Icon name={hovered ? "GripVertical" : icon} size={ICON} color={tone ?? t.c.foregroundMuted} /><Text accessibilityRole="header" numberOfLines={card?.arranging ? 1 : undefined} style={[cardTitle(t), { flex: 1 }, tone ? { color: tone } : null]}>{title}</Text></>}</CardHandle>
      {card?.arranging ? <CardArrows t={t} title={title} card={card} /> : action ? <View style={{ marginRight: -t.space.xs }}>{action}</View> : null}
    </View>
  );
}

/** A block that always shows. `tone`: a state that colours its header's icon and title, never its edge. `action`: a small button at the end of its header. */
export function Section({ t, icon, title, tone, gap = 0, action, children }: { t: Tokens; icon: string; title: string; tone?: string; gap?: number; action?: React.ReactNode; children: React.ReactNode }) {
  const card = useMovableCard({ icon, title });
  return (
    <Frame t={t} card={card}>
      <PlainHeader t={t} icon={icon} title={title} tone={tone} card={card} action={action} />
      <View style={inside(t, gap, card)}>{children}</View>
    </Frame>
  );
}

export function GroupSummary({ t, title, summary, plain = false }: { t: Tokens; title: string; summary?: string | number | null; plain?: boolean }) {
  if (plain) return <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0 }}>
    <Text style={cardTitle(t)}>{title}</Text>
    {summary ? <Text style={t.text.meta}>{summary}</Text> : null}
  </View>;
  return <View accessibilityLiveRegion="polite" style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: t.space.xs }}>
    <Text style={cardTitle(t)}>{title}</Text>
    {summary ? <Pill t={t} text={String(summary)} wrap /> : null}
  </View>;
}

// A block with a header that folds it: a title and a short summary. It opens or folds by itself as the chat moves on,
// until a person chooses.
export function Group({ t, icon, title, summary, wrapSummary, defaultOpen = true, gap = 0, action, detail, children }: { t: Tokens; icon: string; title: string; summary?: string | number | null; wrapSummary?: boolean | "plain"; defaultOpen?: boolean; gap?: number; action?: React.ReactNode | ((expand: () => void) => React.ReactNode); detail?: React.ReactNode; children: React.ReactNode }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const hover = useHover();
  const fade = useHoverFade();
  const open = choice ?? defaultOpen;
  const card = useMovableCard({ icon, title });
  return (
    <Frame t={t} card={card}>
      {card?.arranging ? <PlainHeader t={t} icon={icon} title={title} card={card} /> : <View accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1, minWidth: 0 }} {...card?.handlers}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={[`${open ? "Hide" : "Show"} ${title}`, summary].filter(Boolean).join(", ")} onPress={() => setChoice(!open)} onLongPress={card?.arm} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
          style={({ pressed }) => [heading(t), RING_INSIDE, fade, { flex: 1, minWidth: 0, borderRadius: t.radius.panel - 1, backgroundColor: hover.hovered || pressed ? surface.hover(t) : "transparent" }]}>
          <Icon name={card && hover.hovered ? "GripVertical" : icon} size={ICON} color={t.c.foregroundMuted} />
          {wrapSummary ? <GroupSummary t={t} title={title} summary={summary} plain={wrapSummary === "plain"} /> : <>
            <Text style={cardTitle(t)}>{title}</Text>
            <View style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>{summary === null || summary === undefined || summary === "" ? null : <Pill t={t} text={String(summary)} />}</View>
          </>}
          <FoldArrow t={t} open={open} size={ICON} />
        </Pressable>
        </View>
        {action ? <View style={{ paddingRight: t.space.sm }}>{typeof action === "function" ? action(() => setChoice(true)) : action}</View> : null}
      </View>}
      {open ? <Reveal when={choice !== null}><View style={inside(t, gap, card)}>{children}</View></Reveal> : null}
      {detail ? <View style={inside(t, t.space.sm, card)}>{detail}</View> : null}
    </Frame>
  );
}

/** One line of a block. A row that does something shows it under the pointer, over the block's full inner width. */
export function Row({ t, children, onPress, label, expanded, top = false }: { t: Tokens; children: React.ReactNode; onPress?: () => void; label?: string; expanded?: boolean; top?: boolean }) {
  const hover = useHover();
  const fade = useHoverFade();
  const line = { flexDirection: "row" as const, alignItems: top ? "flex-start" as const : "center" as const, gap: t.space.sm, minHeight: t.compact ? 44 : 28, paddingVertical: top ? 6 : 4 };
  if (!onPress) return <View style={line}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
      style={({ pressed }) => [line, fade, { flexShrink: 1, marginHorizontal: -t.space.sm, paddingHorizontal: t.space.sm, borderRadius: t.radius.control, backgroundColor: hover.hovered || pressed ? surface.hover(t) : "transparent" }]}>
      {children}
    </Pressable>
  );
}

/** The end of a row's first line: how long ago, then whether it opens. Rows that do not open keep the space, so the times line up. */
export function RowEnd({ t, time, open }: { t: Tokens; time: string | null; open?: boolean }) {
  return (
    <View style={{ height: t.text.body.lineHeight, flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
      {time ? <Text style={t.text.meta}>{time}</Text> : null}
      {open === undefined ? <View style={{ width: ICON }} /> : <FoldArrow t={t} open={open} size={ICON} />}
    </View>
  );
}

/** Keeps a small icon on the first line of a row whose text runs over several. */
export const FirstLine = ({ t, children }: { t: Tokens; children: React.ReactNode }) => <View style={{ height: t.text.body.lineHeight, justifyContent: "center" }}>{children}</View>;
