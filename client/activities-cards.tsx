// The Activities cards in the order the user gave them. A card is dragged by its header; Arrange shows only the headers,
// with arrows that do the same for a keyboard, a screen reader or a phone. The drag is the task board's (board/drag.tsx).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { type GestureResponderHandlers, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { ACTIVITY_CARDS, type ActivityCard, moveCard } from "../shared/activities-cards";
import { DragGhost, type DragApi, useBoardDrag, useCardDragHandlers } from "./board/drag";
import { Button, Icon, IconButton, type Tokens, useHover } from "./ui/kit";
import { cannotHover } from "./web";

type Look = { icon: string; title: string };
interface Cards {
  order: readonly ActivityCard[];
  /** The cards drawn now, in order: a card can have nothing to say and draw nothing. */
  shown: readonly ActivityCard[];
  drag: DragApi;
  arranging: boolean;
  /** A card says what it is while it is drawn, and null when it goes. */
  draw(id: ActivityCard, look: Look | null): void;
  move(id: ActivityCard, before: ActivityCard | null): void;
}

const CardsContext = createContext<Cards | null>(null);
const CardContext = createContext<ActivityCard | null>(null);
const NO_ID = "";
// A phone's browser scrolls with the finger that would drag, so there the arrows move a card.
const DRAGS = !(Platform.OS === "web" && cannotHover());
const TOUCH = cannotHover();

/** What a card needs to be moved; null for one that stands alone, outside the list. */
export interface MovableCard {
  arranging: boolean;
  handlers: GestureResponderHandlers;
  arm?: () => void;
  place: { ref(view: View | null): void; held: boolean; target: boolean };
  arrows: { up: (() => void) | null; down: (() => void) | null };
}

export function useMovableCard({ icon, title }: Look): MovableCard | null {
  const cards = useContext(CardsContext);
  const id = useContext(CardContext);
  const handlers = useCardDragHandlers("", id ?? NO_ID, cards && id && DRAGS ? cards.drag : null);
  const draw = cards?.draw;
  useEffect(() => {
    if (id) draw?.(id, { icon, title });
  }, [draw, id, icon, title]);
  useEffect(() => () => { if (id) draw?.(id, null); }, [draw, id]);
  if (!cards || !id) return null;
  const { drag, shown, move } = cards;
  const at = shown.indexOf(id);
  return {
    arranging: cards.arranging,
    handlers,
    arm: TOUCH && DRAGS ? () => drag.arm(id) : undefined,
    place: { ref: drag.card("", id), held: drag.state?.taskId === id || drag.isArmed(id), target: drag.state?.target?.before === id },
    arrows: { up: at > 0 ? () => move(id, shown[at - 1]!) : null, down: at >= 0 && at < shown.length - 1 ? () => move(id, shown[at + 2] ?? null) : null },
  };
}

/** Where a dragged card will land. It lies in the gap between two cards, so nothing moves under the pointer. */
const DropLine = ({ t }: { t: Tokens }) => <View testID="activities-drop-line" style={{ pointerEvents: "none", position: "absolute", left: t.space.xs, right: t.space.xs, top: -1 - t.space.sm / 2, height: 2, borderRadius: 1, backgroundColor: t.c.accent }} />;

/** A card's place in the list. */
export function CardPlace({ t, card, children }: { t: Tokens; card: MovableCard | null; children: ReactNode }) {
  if (!card) return <>{children}</>;
  const { ref, held, target } = card.place;
  return <View ref={ref}>{target ? <DropLine t={t} /> : null}<View style={{ opacity: held ? 0.4 : 1 }}>{children}</View></View>;
}

/** The start of a card's header, by which it is dragged: its icon, a grip under the pointer, and its title. */
export function CardHandle({ card, children }: { card: MovableCard | null; children(hovered: boolean): ReactNode }) {
  const hover = useHover();
  const row = { flex: 1, minWidth: 0, flexDirection: "row" as const, alignItems: "center" as const, gap: 8, alignSelf: "stretch" as const };
  if (!card || !DRAGS) return <View style={row}>{children(false)}</View>;
  // Not a button: it has nothing to press, so a keyboard and a screen reader pass over it and read the title.
  // The drag sits around it, because a Pressable's own press handlers would replace the drag's.
  return (
    <View {...card.handlers} style={{ flex: 1, minWidth: 0, alignSelf: "stretch" }}>
      <Pressable accessible={false} tabIndex={-1} onLongPress={card.arm} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut} style={[row, Platform.OS === "web" ? ({ cursor: "grab", userSelect: "none" } as object) : null]}>{children(hover.hovered)}</Pressable>
    </View>
  );
}

/** The arrows at the end of a card's header while cards are arranged. */
export function CardArrows({ t, title, card }: { t: Tokens; title: string; card: MovableCard }) {
  const { up, down } = card.arrows;
  return (
    <View style={{ flexDirection: "row", gap: t.compact ? t.space.sm : 2, marginRight: -t.space.xs }}>
      <IconButton t={t} size={t.compact ? "md" : "sm"} icon="ArrowUp" label={`Move ${title} up`} disabled={!up} onPress={() => up?.()} />
      <IconButton t={t} size={t.compact ? "md" : "sm"} icon="ArrowDown" label={`Move ${title} down`} disabled={!down} onPress={() => down?.()} />
    </View>
  );
}

/** The cards that have something to show, in the user's order. */
export function CardList({ t, cards }: { t: Tokens; cards: Partial<Record<ActivityCard, ReactNode>> }) {
  const list = useContext(CardsContext)!;
  const target = list.drag.state?.target;
  return (
    <>
      {list.order.map((id) => (cards[id] ? <CardContext.Provider key={id} value={id}>{cards[id]}</CardContext.Provider> : null))}
      {/* Takes back the gap before it, so it adds no height. */}
      <View style={{ marginTop: -t.space.sm }}>{target && target.before === null ? <View style={{ top: t.space.sm }}><DropLine t={t} /></View> : null}</View>
    </>
  );
}

/** The scrolling area that holds the cards and one drag. */
export function CardScroller({ t, order, onOrder, saveError, arranging, onArranged, onScrolled, children }: { t: Tokens; order: readonly ActivityCard[]; onOrder(order: ActivityCard[]): void; saveError: string | null; arranging: boolean; onArranged(): void; onScrolled(scrolled: boolean): void; children: ReactNode }) {
  const [looks, setLooks] = useState<Partial<Record<ActivityCard, Look>>>({});
  const draw = useCallback((id: ActivityCard, look: Look | null) => setLooks((previous) => {
    const { [id]: _gone, ...rest } = previous;
    return look ? { ...rest, [id]: look } : rest;
  }), []);
  const shown = useMemo(() => order.filter((id) => looks[id]), [order, looks]);
  const move = (id: ActivityCard, before: ActivityCard | null) => {
    const next = moveCard(order, shown, id, before);
    if (next.join() !== order.join()) onOrder(next);
  };
  const { root, value: drag, lift } = useBoardDrag([{ column: { id: "cards" }, lanes: [{ key: "", tasks: shown.map((id) => ({ id })) }] }], (id, target) => move(id as ActivityCard, target.before as ActivityCard | null), false, "vertical", t.space.sm);
  const { onScroll, ...scroller } = drag.scroller("board", false);
  return (
    <CardsContext.Provider value={{ order, shown, drag, arranging, draw, move }}>
      <View ref={root} {...lift} style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        <ScrollView {...scroller} onScroll={(event) => { onScroll(event); onScrolled(event.nativeEvent.contentOffset.y > 0); }} style={{ flex: 1 }}>
          <View ref={drag.column("cards")} style={{ padding: t.space.md, paddingTop: t.space.xs, gap: t.space.sm }}>
            {saveError ? <Text accessibilityRole="alert" style={[t.text.danger, { paddingHorizontal: t.space.xs }]}>The order of the cards was not saved: {saveError}</Text> : null}
            {arranging ? (
              <View style={{ gap: t.space.sm, paddingHorizontal: t.space.xs, paddingBottom: t.space.xs }}>
                <Text style={t.text.meta}>{DRAGS ? "Drag a card by its title, or use its arrows." : "Move a card with its arrows."} The order is for every chat on this device.</Text>
                <View style={{ flexDirection: "row", gap: t.space.xs }}>
                  <Button t={t} size="sm" icon="Check" label="Done" onPress={onArranged} />
                  <Button t={t} size="sm" variant="ghost" icon="RotateCcw" label="Default order" disabled={order.join() === ACTIVITY_CARDS.join()} onPress={() => onOrder([])} />
                </View>
              </View>
            ) : null}
            {children}
          </View>
        </ScrollView>
        <DragGhost drag={drag}>{(id) => {
          const look = looks[id as ActivityCard];
          // Shorter than a card, so the line where it will land shows beside it.
          return look ? (
            <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "70%", gap: t.space.sm, minHeight: t.compact ? 48 : 40, paddingHorizontal: t.space.md, borderRadius: t.radius.panel, borderWidth: 1, borderColor: t.c.border, backgroundColor: t.c.surface2 }}>
              <Icon name={look.icon} size={14} color={t.c.foregroundMuted} /><Text numberOfLines={1} style={[t.text.heading, { flexShrink: 1 }]}>{look.title}</Text>
            </View>
          ) : null;
        }}</DragGhost>
      </View>
    </CardsContext.Provider>
  );
}
