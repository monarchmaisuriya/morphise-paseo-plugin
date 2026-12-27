import { describe, expect, it } from "vitest";
import { ACTIVITY_CARDS, activityCardSettings, cardOrder, moveCard } from "./activities-cards";

describe("the order of the Activities cards", () => {
  it("is the default one until a card is moved", () => {
    expect(cardOrder([])).toEqual(ACTIVITY_CARDS);
    expect(cardOrder(activityCardSettings.schema.parse({}).order)).toEqual(ACTIVITY_CARDS);
    expect(activityCardSettings.schema.parse({ order: "broken" }).order).toEqual([]);
  });
  it("keeps colour and motion on for orders saved before the setting existed", () => {
    expect(activityCardSettings.schema.parse({ order: ["history"] })).toEqual({ order: ["history"], colorAndMotion: true });
  });
  it("retires Next without moving the other cards", () => {
    const saved = ["history", "next", ...ACTIVITY_CARDS.filter((id) => id !== "history")];
    expect(cardOrder(saved)).toEqual(saved.filter((id) => id !== "next"));
  });
  it("retires Now from saved card orders without moving remaining cards", () => {
    const saved = ["history", "now", ...ACTIVITY_CARDS.filter(id => id !== "history")];
    expect(cardOrder(saved)).toEqual(saved.filter(id => id !== "now"));
  });
  it("drops unknown and repeated names from a saved order", () => {
    const saved = ["history", "calendar", ...ACTIVITY_CARDS.filter((id) => id !== "history"), "steps"];
    expect(cardOrder(saved)).toEqual(["history", ...ACTIVITY_CARDS.filter((id) => id !== "history")]);
  });
  it("puts a card a later version adds after the one before it by default", () => {
    const saved = ["history", ...ACTIVITY_CARDS.filter((id) => id !== "history" && id !== "evidence")];
    const order = cardOrder(saved);
    expect(order).toHaveLength(ACTIVITY_CARDS.length);
    expect(order[order.indexOf("evidence") - 1]).toBe(ACTIVITY_CARDS[ACTIVITY_CARDS.indexOf("evidence") - 1]);
    expect(cardOrder(["now"])).toEqual(ACTIVITY_CARDS);
    expect(cardOrder(ACTIVITY_CARDS.slice(1))[0]).toBe("swarm");
  });
});

describe("moving a card", () => {
  const order = ["needs-you", "steps", "stats", "history", "source", "close-out"] as const;
  it("puts it before the card it was dropped on", () => {
    expect(moveCard(order, order, "history", "needs-you")).toEqual(["history", "needs-you", "steps", "stats", "source", "close-out"]);
    expect(moveCard(order, order, "needs-you", "history")).toEqual(["steps", "stats", "needs-you", "history", "source", "close-out"]);
  });
  it("puts it after the last shown card, so hidden ones below keep their place", () => {
    expect(moveCard(order, ["steps", "stats", "source"], "steps", null)).toEqual(["needs-you", "stats", "history", "source", "steps", "close-out"]);
  });
  it("changes nothing when it is the only card, or is dropped before itself or an unknown card", () => {
    expect(moveCard(order, ["steps"], "steps", null)).toEqual(order);
    expect(moveCard(order, order, "steps", "steps")).toEqual(order);
    expect(moveCard(order, order, "steps", "swarm")).toEqual(order);
  });
});
