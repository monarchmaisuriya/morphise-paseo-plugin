import { describe, expect, it } from "vitest";
import { emptyNavHistory, stepPlace, visitPlace, type NavPlace } from "./nav-history";

const at = (key: string): NavPlace<string> => ({ key, kind: "agent", ref: key });

describe("navigation history", () => {
  it("records new places, ignores the current one, and goes back and forward through them", () => {
    let history = emptyNavHistory<string>();
    for (const key of ["a", "b", "b", "c"]) history = visitPlace(history, at(key));
    expect(history.places.map((place) => place.key)).toEqual(["a", "b", "c"]);
    const back = stepPlace(history, -1)!;
    expect(back.place.key).toBe("b");
    history = visitPlace(back.history, at("b"));
    expect(history.index).toBe(1);
    expect(history.places).toHaveLength(3);
    const forward = stepPlace(history, 1)!;
    expect(forward.place.key).toBe("c");
    history = visitPlace(forward.history, at("c"));
    expect(stepPlace(history, 1)).toBeNull();
  });

  it("drops the forward places when a new place is opened after going back, and stops at the start", () => {
    let history = emptyNavHistory<string>();
    for (const key of ["a", "b", "c"]) history = visitPlace(history, at(key));
    history = visitPlace(stepPlace(history, -1)!.history, at("b"));
    history = visitPlace(history, at("d"));
    expect(history.places.map((place) => place.key)).toEqual(["a", "b", "d"]);
    history = visitPlace(stepPlace(history, -1)!.history, at("b"));
    history = visitPlace(stepPlace(history, -1)!.history, at("a"));
    expect(stepPlace(history, -1)).toBeNull();
  });

  it("records a different place when Back did not lead where it asked, and keeps at most 50", () => {
    let history = emptyNavHistory<string>();
    for (const key of ["a", "b"]) history = visitPlace(history, at(key));
    history = visitPlace(stepPlace(history, -1)!.history, at("x"));
    expect(history.places.map((place) => place.key)).toEqual(["a", "x"]);
    for (let n = 0; n < 60; n++) history = visitPlace(history, at(`p${n}`));
    expect(history.places).toHaveLength(50);
    expect(history.index).toBe(49);
  });
});
