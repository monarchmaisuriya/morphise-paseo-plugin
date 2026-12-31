import { describe, expect, it } from "vitest";
import { profileSchema } from "../profile";
import { POLISH_DEFAULTS, polishPrefs, pagesOn } from "./prefs";

describe("pagesOn", () => {
  it("is on unless the profile turned it off", () => {
    expect(pagesOn(undefined)).toBe(true);
    expect(pagesOn({})).toBe(true);
    expect(pagesOn({ html: true })).toBe(true);
    expect(pagesOn({ html: false })).toBe(false);
  });
});

describe("chat preferences from Morphise's profile", () => {
  it("draws one fixed look whatever the profile holds", () => {
    const prefs = polishPrefs(undefined);
    expect(prefs).toMatchObject({ sidebarRail: true, sidebarRailWidth: 44, sidebarRailFill: "rows", tweaks: { terminalPadding: "2" }, sidebarNavigationLayout: "tiles", sidebarNavigationTileHeight: 42, headerDivider: false, headerButtonsTop: 6, loader: "arc", windowStyle: "paseo", diagrams: "mermaid", images: "small", iconSet: "lucide", merge: "on", failedOpen: true, syntax: "one-dark-darker-mariana", runAutoSend: true });
    expect(prefs.selectionActions).toEqual(["quote", "reply", "side", "copy", "bookmark"]);
    expect(prefs.richText).toEqual({ quote: "a", table: "d", code: "a", inline: "a", heading: "a", list: "a", callout: "a", rule: "a" });
    expect([prefs.textPx, prefs.codePx]).toEqual([null, null]);
  });

  it("reads the app rail's design, and falls back to Rows for one it does not know", () => {
    expect(polishPrefs({ polish: { railDesign: "minimal" } })).toMatchObject({ sidebarRailFill: "minimal", sidebarRailWidth: 44 });
    const unknown = profileSchema.parse({ chat: { polish: { railDesign: "round" } } }).chat;
    expect(polishPrefs(unknown).sidebarRailFill).toBe("rows");
    expect(polishPrefs({ polish: {} }).sidebarRailIcons).toBe("outlined");
    expect(polishPrefs({ polish: { railIcons: "filled" } }).sidebarRailIcons).toBe("filled");
    expect(polishPrefs({ polish: { railDesign: "rows" } }).sidebarRailFill).toBe("rows");
  });

  it("reads each feature switch from chat.polish, and recap from the chat settings", () => {
    const off = polishPrefs(undefined);
    expect([off.nativeStyle, off.selection, off.imageStacks, off.html, off.linkIcons, off.hoverPreviews, off.tableCopy, off.runButtons, off.recap]).toEqual(["paseo", "on", "off", "on", "on", false, true, true, "on"]);
    const on = polishPrefs({ recap: false, polish: { restyle: true, selection: false, imageStacks: true, html: false, linkIcons: false, hoverPreviews: true, tableCopy: false, runButtons: false } });
    expect([on.nativeStyle, on.selection, on.imageStacks, on.html, on.linkIcons, on.hoverPreviews, on.tableCopy, on.runButtons, on.recap]).toEqual(["design", "off", "on", "off", "off", true, false, false, "off"]);
  });

  it("keeps a switch it cannot read at its default, and keeps keys it does not know", () => {
    const parse = (polish: unknown) => profileSchema.parse({ chat: { polish } }).chat?.polish;
    expect(parse({ restyle: "yes", html: false })).toEqual({ html: false });
    // A newer version's key survives, so saving here does not erase it.
    expect(parse({ fromNewerVersion: { a: 1 }, html: true })).toEqual({ fromNewerVersion: { a: 1 }, html: true });
    expect(profileSchema.parse({ chat: { polish: "not an object" } }).chat?.polish).toBeUndefined();
  });

  it("reads an unset switch as the default the settings screens remove", () => {
    const prefs = polishPrefs(undefined);
    const onOff = (value: unknown) => (value ? "on" : "off");
    expect({ restyle: prefs.nativeStyle, selection: prefs.selection, imageStacks: prefs.imageStacks, html: prefs.html, linkIcons: prefs.linkIcons, hoverPreviews: prefs.hoverPreviews, tableCopy: prefs.tableCopy, runButtons: prefs.runButtons }).toEqual({
      restyle: POLISH_DEFAULTS.restyle ? "design" : "paseo", selection: onOff(POLISH_DEFAULTS.selection), imageStacks: onOff(POLISH_DEFAULTS.imageStacks), html: onOff(POLISH_DEFAULTS.html), linkIcons: onOff(POLISH_DEFAULTS.linkIcons), hoverPreviews: POLISH_DEFAULTS.hoverPreviews, tableCopy: POLISH_DEFAULTS.tableCopy, runButtons: POLISH_DEFAULTS.runButtons,
    });
  });
});
