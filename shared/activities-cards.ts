// The cards of Activities, the order they are drawn in, which the user sets by dragging a card, and whether they use colour and motion.
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const ACTIVITY_CARDS = ["swarm", "next", "needs-you", "now", "timeline", "steps", "stats", "pull-requests", "failed", "files-changed", "evidence", "paste", "artifacts", "history", "source", "members", "close-out"] as const;
export type ActivityCard = (typeof ACTIVITY_CARDS)[number];

/** Kept on this device, for every chat. An empty order is the default one; `colorAndMotion` off draws the model's bar gray and keeps the cards still. */
export const activityCardSettings = defineSettings({ id: "activities-cards", scope: "device", version: 1, schema: z.object({
  order: z.array(z.string().max(40)).max(40).catch([]).default([]),
  colorAndMotion: z.boolean().catch(true).default(true),
}) });

/** The saved order without unknown or repeated names. A card it misses follows the card before it in the default order. */
export function cardOrder(saved: readonly string[]): ActivityCard[] {
  const order = [...new Set(saved)].filter((id): id is ActivityCard => (ACTIVITY_CARDS as readonly string[]).includes(id));
  ACTIVITY_CARDS.forEach((id, index) => {
    if (!order.includes(id)) order.splice(index === 0 ? 0 : order.indexOf(ACTIVITY_CARDS[index - 1]!) + 1, 0, id);
  });
  return order;
}

/**
 * `order` with `id` moved right before `before`, or right after the last of the other `shown` cards when that is null.
 * Cards that are not shown keep their place among the others.
 */
export function moveCard(order: readonly ActivityCard[], shown: readonly ActivityCard[], id: ActivityCard, before: ActivityCard | null): ActivityCard[] {
  const rest = order.filter((card) => card !== id);
  const last = rest.filter((card) => shown.includes(card)).at(-1);
  const at = before !== null ? rest.indexOf(before) : last ? rest.indexOf(last) + 1 : -1;
  return at < 0 ? [...order] : [...rest.slice(0, at), id, ...rest.slice(at)];
}
