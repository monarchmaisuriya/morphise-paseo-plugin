import { describe, expect, it, vi } from "vitest";
import { polishPrefs } from "../../shared/polish/prefs";
import { centeredMetrics } from "./web/control-font";
import { optionVariables } from "./web/restyle-css";
import { registerWeb, rootChoices } from "./web.register";

const platform = vi.hoisted(() => ({ OS: "web" }));
vi.mock("react-native", () => ({ Platform: platform }));

describe("Paseo page restyle", () => {
  it("does nothing outside the browser", () => {
    platform.OS = "ios";
    // Any use of the client would throw on this empty object.
    const stop = registerWeb({ client: {} } as Parameters<typeof registerWeb>[0]);
    expect(stop).toBeTypeOf("function");
    stop();
    platform.OS = "web";
  });

  it("enables quick replies by default and allows opting out with either appearance", () => {
    expect(rootChoices(polishPrefs(undefined)).replies).toBe("on");
    expect(rootChoices(polishPrefs({ polish: { restyle: true } })).replies).toBe("on");
    expect(rootChoices(polishPrefs({ polish: { quickReplies: false } })).replies).toBe("a");
    expect(rootChoices(polishPrefs({ polish: { restyle: true, quickReplies: false } })).replies).toBe("a");
  });

  it("keeps image stacks off while Paseo's own look is chosen", () => {
    expect(rootChoices(polishPrefs({ polish: { imageStacks: true } })).stacks).toBe("off");
    expect(rootChoices(polishPrefs({ polish: { restyle: true, imageStacks: true } })).stacks).toBe("on");
  });

  it("writes only the fixed choices that differ from Paseo's look: the loader, small thumbnails and the table style", () => {
    for (const choices of [rootChoices(polishPrefs(undefined)), rootChoices(polishPrefs({ polish: { restyle: true } }))]) {
      const written = Object.fromEntries(Object.entries(choices).filter(([, value]) => value !== "a"));
      expect(written).toEqual({ replies: "on", images: "small", stacks: written.stacks, stackopen: "hover", steps: "full", loader: "arc", table: "d" });
      expect([choices.width, choices["float-radius"], choices["float-gap"], choices["loader-color"], choices.thumbs, choices.window]).toEqual(["a", "a", "a", "a", "a", "a"]);
      expect(optionVariables(choices)).toEqual({});
    }
  });
});
