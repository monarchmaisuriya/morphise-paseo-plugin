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
  it("reads loader variants and customization while rejecting unsafe custom colors", () => {
    const chat = profileSchema.parse({ chat: { polish: { loader: "dualring", loaderSpeed: "fast", loaderDirection: "reverse", loaderWeight: "bold", loaderColor: "white", loaderCustomColor: "#ffffff" } } }).chat;
    expect(polishPrefs(chat)).toMatchObject({ loader: "dualring", loaderSpeed: "fast", loaderDirection: "reverse", loaderWeight: "bold", loaderColor: "white", loaderCustomColor: "#ffffff" });
    expect(polishPrefs(undefined)).toMatchObject({ loaderSpeed: "normal", loaderDirection: "normal", loaderWeight: "regular", loaderCustomColor: "" });
    expect(profileSchema.parse({ chat: { polish: { loaderCustomColor: "red;display:none", loaderSpeed: "unlimited" } } }).chat?.polish).toEqual({});
  });
  it("keeps toolbar appearance independent and defaults to empty", () => {
    expect(polishPrefs(undefined).sidebarToolbarFill).toBe("empty");
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarToolbarFill: "filled", sidebarNavigationFill: "empty" } } }).chat)).toMatchObject({ sidebarToolbarFill: "filled", sidebarNavigationFill: "empty" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarToolbarFill: "invalid" } } }).chat).sidebarToolbarFill).toBe("empty");
  });

  it("defaults tile height to 48 and preserves supported custom sizes", () => {
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: 36 } } }).chat).sidebarNavigationTileHeight).toBe(38);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: 38 } } }).chat).sidebarNavigationTileHeight).toBe(38);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: 42 } } }).chat).sidebarNavigationTileHeight).toBe(42);
    expect(polishPrefs(undefined).sidebarNavigationTileHeight).toBe(48);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: 88 } } }).chat).sidebarNavigationTileHeight).toBe(72);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: 0 } } }).chat).sidebarNavigationTileHeight).toBe(48);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationTileHeight: "64" } } }).chat).sidebarNavigationTileHeight).toBe(48);
  });

  it("defaults navigation layout to stacked and validates dynamic layout choices", () => {
    expect(polishPrefs(undefined).sidebarNavigationLayout).toBe("stacked");
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationLayout: "split" } } }).chat).sidebarNavigationLayout).toBe("split");
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationLayout: "tiles" } } }).chat).sidebarNavigationLayout).toBe("tiles");
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationLayout: "" } } }).chat).sidebarNavigationLayout).toBe("stacked");
  });

  it("validates navigation alignment and fill with left and empty defaults", () => {
    expect(polishPrefs(undefined)).toMatchObject({ sidebarNavigationAlignment: "left", sidebarNavigationFill: "empty" });
    const chat = profileSchema.parse({ chat: { polish: { sidebarNavigationAlignment: "right", sidebarNavigationFill: "filled" } } }).chat;
    expect(polishPrefs(chat)).toMatchObject({ sidebarNavigationAlignment: "right", sidebarNavigationFill: "filled" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationAlignment: "center" } } }).chat).sidebarNavigationAlignment).toBe("center");
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarNavigationAlignment: "", sidebarNavigationFill: null } } }).chat)).toMatchObject({ sidebarNavigationAlignment: "left", sidebarNavigationFill: "empty" });
  });

  it("keeps the app rail off by default and reads an explicit on choice", () => {
    expect(polishPrefs(undefined).sidebarRail).toBe(false);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRail: true } } }).chat).sidebarRail).toBe(true);
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRail: "yes" } } }).chat).sidebarRail).toBe(false);
  });

  it("reads the app rail width and button appearance with safe defaults", () => {
    expect(polishPrefs(undefined)).toMatchObject({ sidebarRailWidth: 52, sidebarRailFill: "empty" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailWidth: 68, sidebarRailFill: "filled" } } }).chat)).toMatchObject({ sidebarRailWidth: 68, sidebarRailFill: "filled" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailWidth: 500, sidebarRailFill: "solid" } } }).chat)).toMatchObject({ sidebarRailWidth: 52, sidebarRailFill: "empty" });
    expect(polishPrefs(undefined)).toMatchObject({ sidebarRailStyle: "line", headerDivider: true, headerButtons: true });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailStyle: "container", headerDivider: false, headerButtons: false } } }).chat)).toMatchObject({ sidebarRailStyle: "container", headerDivider: false, headerButtons: false });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailStyle: "boxed" } } }).chat)).toMatchObject({ sidebarRailStyle: "line" });
    expect(polishPrefs(undefined)).toMatchObject({ sidebarRailIconSize: 18, sidebarRailIconWeight: 2.25, headerHidden: [], headerButtonsTop: 2 });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailIconSize: 22, sidebarRailIconWeight: 1.5, headerHidden: ["git", "plugin:Session stats"], headerButtonsTop: 4 } } }).chat)).toMatchObject({ sidebarRailIconSize: 22, sidebarRailIconWeight: 1.5, headerHidden: ["git", "plugin:Session stats"], headerButtonsTop: 4 });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailIconSize: 30, headerButtonsTop: 9 } } }).chat)).toMatchObject({ sidebarRailIconSize: 18, headerButtonsTop: 2 });
  });

  it("keeps upper navigation styling on by default and preserves an explicit off choice", () => {
    expect(polishPrefs(undefined).sidebarNavigation).toBe(true);
    const chat = profileSchema.parse({ chat: { polish: { sidebarNavigation: false } } }).chat;
    expect(chat?.polish?.sidebarNavigation).toBe(false);
    expect(polishPrefs(chat).sidebarNavigation).toBe(false);
    expect(polishPrefs({ polish: { sidebarNavigation: true } }).sidebarNavigation).toBe(true);
  });

  it("uses unfilled buttons inside a filled rail container and accepts 14px icons", () => {
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailStyle: "container", sidebarRailFill: "filled", sidebarRailIconSize: 14 } } }).chat)).toMatchObject({ sidebarRailStyle: "container", sidebarRailFill: "empty", sidebarRailIconSize: 14 });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailStyle: "line", sidebarRailFill: "filled" } } }).chat)).toMatchObject({ sidebarRailFill: "filled" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailFill: "bordered" } } }).chat)).toMatchObject({ sidebarRailFill: "bordered" });
    expect(polishPrefs(profileSchema.parse({ chat: { polish: { sidebarRailStyle: "container", sidebarRailFill: "bordered" } } }).chat)).toMatchObject({ sidebarRailFill: "empty" });
  });

  it("leaves Paseo's look by default", () => {
    const prefs = polishPrefs(undefined);
    expect(prefs).toMatchObject({ nativeStyle: "paseo", windowStyle: "paseo", diagrams: "mermaid", html: "on", images: "native", imageStacks: "off", iconSet: "lucide", recap: "off", merge: "on", selection: "on", failedOpen: true });
    expect(prefs.selectionActions).toEqual(["quote", "reply", "side", "copy", "bookmark"]);
  });

  it("reads options Morphise already had from their Morphise keys", () => {
    const prefs = polishPrefs({ reasoning: "fold", commandColors: false, wrap: false, hideFinished: ["read", "shell", "fetch"], strength: "faded", density: "compact", recap: true, phones: "paseo", labels: "label" });
    expect(prefs).toMatchObject({ reasoning: "collapsed", commandColors: "expanded", diffWrap: "off", hidden: ["read", "fetch"], steps: "faded", density: "compact", recap: "on", phoneChat: "off" });
    expect(prefs.rowIcons).toEqual({ steps: "hide", tool: "hide", thought: "hide" });
  });

  it("reads the rest from chat.polish; a value it cannot read falls back alone, and an unknown key is kept", () => {
    expect(polishPrefs({ polish: { restyle: true, window: "floating", richText: { table: "d" }, html: true } })).toMatchObject({ nativeStyle: "design", windowStyle: "floating", html: "on", richText: { table: "d", quote: "a" } });
    const parse = (polish: unknown) => profileSchema.parse({ chat: { polish } }).chat?.polish;
    expect(parse({ loader: "orb", selectionActions: ["quote", "bookmark"] })).toEqual({ loader: "orb", selectionActions: ["quote", "bookmark"] });
    // A bad value drops only itself; the profile and every other choice still apply.
    expect(parse({ loader: "spinner", restyle: true })).toEqual({ restyle: true });
    expect(parse({ textPx: 40, codePx: 14 })).toEqual({ codePx: 14 });
    // A newer version's key survives, so saving here does not erase it.
    expect(parse({ fromNewerVersion: { a: 1 }, html: true })).toEqual({ fromNewerVersion: { a: 1 }, html: true });
    expect(profileSchema.parse({ chat: { polish: "not an object" } }).chat?.polish).toBeUndefined();
  });

  it("reads an unset option as the default the settings screens remove", () => {
    const prefs = polishPrefs(undefined);
    const onOff = (value: unknown) => (value ? "on" : "off");
    expect({
      merge: prefs.merge, failedOpen: prefs.failedOpen, images: prefs.images, imageStacks: prefs.imageStacks, imageStackOpen: prefs.imageStackOpen, selection: prefs.selection, restyle: prefs.nativeStyle, window: prefs.windowStyle, loader: prefs.loader, loaderSize: prefs.loaderSize, diagrams: prefs.diagrams, iconSet: prefs.iconSet, html: prefs.html, syntax: prefs.syntax,
      mergeMin: prefs.mergeMin, diffLineNumbers: prefs.diffLineNumbers, thoughtFirstLine: prefs.thoughtFirstLine, barButtons: prefs.barButtons, barPosition: prefs.barPosition, sideModel: prefs.sideModel, thumbCorners: prefs.thumbCorners, replyWidth: prefs.replyWidth, floatingRadius: prefs.floatingRadius, floatingGap: prefs.floatingGap, loaderColor: prefs.loaderColor, pageHeight: prefs.pageHeight,
      uiFont: prefs.uiFont, markdownStyle: prefs.markdownStyle, hoverPreviews: prefs.hoverPreviews, hoverDelay: prefs.hoverDelay, previewWrap: prefs.previewWrap, previewLineNumbers: prefs.previewLineNumbers, previewStripes: prefs.previewStripes, tableCopy: prefs.tableCopy, runButtons: prefs.runButtons,
      runOutput: prefs.runOutput, runLines: prefs.runLines, runPanelButtons: prefs.runPanelButtons, runCard: prefs.runCard, runShell: prefs.runShell, runAutoSend: prefs.runAutoSend,
    }).toEqual({
      merge: onOff(POLISH_DEFAULTS.merge), failedOpen: POLISH_DEFAULTS.failedOpen, images: POLISH_DEFAULTS.images, imageStacks: onOff(POLISH_DEFAULTS.imageStacks), imageStackOpen: POLISH_DEFAULTS.imageStackOpen, selection: onOff(POLISH_DEFAULTS.selection), restyle: POLISH_DEFAULTS.restyle ? "design" : "paseo", window: POLISH_DEFAULTS.window, loader: POLISH_DEFAULTS.loader, loaderSize: POLISH_DEFAULTS.loaderSize, diagrams: POLISH_DEFAULTS.diagrams, iconSet: POLISH_DEFAULTS.iconSet, html: onOff(POLISH_DEFAULTS.html), syntax: POLISH_DEFAULTS.syntax,
      mergeMin: POLISH_DEFAULTS.mergeMin, diffLineNumbers: POLISH_DEFAULTS.diffLineNumbers, thoughtFirstLine: POLISH_DEFAULTS.thoughtFirstLine, barButtons: POLISH_DEFAULTS.barButtons, barPosition: POLISH_DEFAULTS.barPosition, sideModel: POLISH_DEFAULTS.sideModel, thumbCorners: POLISH_DEFAULTS.thumbCorners, replyWidth: POLISH_DEFAULTS.replyWidth, floatingRadius: POLISH_DEFAULTS.floatingRadius, floatingGap: POLISH_DEFAULTS.floatingGap, loaderColor: POLISH_DEFAULTS.loaderColor, pageHeight: POLISH_DEFAULTS.pageHeight,
      uiFont: POLISH_DEFAULTS.uiFont, markdownStyle: POLISH_DEFAULTS.markdownStyle, hoverPreviews: POLISH_DEFAULTS.hoverPreviews, hoverDelay: POLISH_DEFAULTS.hoverDelay, previewWrap: POLISH_DEFAULTS.previewWrap, previewLineNumbers: POLISH_DEFAULTS.previewLineNumbers, previewStripes: POLISH_DEFAULTS.previewStripes, tableCopy: POLISH_DEFAULTS.tableCopy, runButtons: POLISH_DEFAULTS.runButtons,
      runOutput: POLISH_DEFAULTS.runOutput, runLines: POLISH_DEFAULTS.runLines, runPanelButtons: POLISH_DEFAULTS.runPanelButtons, runCard: POLISH_DEFAULTS.runCard, runShell: POLISH_DEFAULTS.runShell, runAutoSend: POLISH_DEFAULTS.runAutoSend,
    });
    // Sending finished runs to the agent stays off until turned on.
    expect(polishPrefs(undefined).runAutoSend).toBe(false);
    expect(polishPrefs({ polish: { runAutoSend: true } }).runAutoSend).toBe(true);
    // Run output: saved values are read back; a value outside the lists is dropped, so the default applies.
    expect(polishPrefs({ polish: { runOutput: "card", runLines: 40, runPanelButtons: "both", runCard: "hidden", runShell: "login" } })).toMatchObject({ runOutput: "card", runLines: 40, runPanelButtons: "both", runCard: "hidden", runShell: "login" });
    expect(profileSchema.parse({ chat: { polish: { runLines: 12, runCard: "line" } } }).chat?.polish).toEqual({ runCard: "line" });
    // Exact sizes are unset by default, so rows keep following the step sizes.
    expect([prefs.textPx, prefs.codePx]).toEqual([null, null]);
  });
});
