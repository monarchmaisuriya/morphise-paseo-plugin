import { z } from "zod";
import type { ChatSettings } from "../chat-view";
import { recapOn } from "../chat-view";
import type { SidebarIndicatorLayout, SidebarStatusSettings } from "./sidebar-status";

// Morphise's chat preferences (ported code, credits in NOTICE.md), kept in Morphise's
// profile. Options Morphise already had keep their Morphise key (one owner each); the rest live in
// `chat.polish`. `polishPrefs` gives the ported code its `Prefs` shape.

// Pages (html_render) are on unless turned off: a profile stores no key for on (the default, removed when saved) and
// `false` for off. The one rule every reader of the switch uses.
export function pagesOn(polish: { html?: boolean } | undefined): boolean {
  return polish?.html !== false;
}

// The Theme setting's stored values; labels and colours are in ./theme (THEME_STYLES, chosenTheme).
export const THEME_STYLE_VALUES = ["morphise", "glass"] as const;
// Clawd Glass's three choices (Morphise 0.193) were replaced by Morphise Glass, which a saved one now reads as.
const RETIRED_THEMES = new Set(["clawd-light", "clawd-dark", "clawd-auto"]);
function themeStyle(value: unknown) {
  return typeof value === "string" && RETIRED_THEMES.has(value) ? "glass" : value;
}

// The app rail's looks: buttons drawn as bordered cards 8px apart, or bare icons with 4px around each.
export const RAIL_DESIGNS = ["bordered", "minimal", "rows"] as const;
export type RailDesign = (typeof RAIL_DESIGNS)[number];
// The Minimal rail's icons: Lucide's outlines, or filled versions of them.
export const RAIL_ICONS = ["outlined", "filled"] as const;
export type RailIcons = (typeof RAIL_ICONS)[number];

export const HIDEABLE = ["read", "search", "fetch", "task", "todo"] as const;
export type Hideable = (typeof HIDEABLE)[number];
export const RICH_TEXT = ["quote", "table", "code", "inline", "heading", "list", "callout", "rule"] as const;
export type RichText = (typeof RICH_TEXT)[number];
export const LOADERS = ["dots", "sparkle", "spokes", "dotring", "orb", "matrix", "snake", "ring", "dualring", "bars", "pulse", "bounce", "centerring", "arc"] as const;
export type Loader = (typeof LOADERS)[number];
export const ICON_SETS = ["untitled", "hugeicons"] as const;
export type IconSet = "lucide" | (typeof ICON_SETS)[number];
export const ICON_KINDS = ["steps", "tool", "thought"] as const;
export type IconKind = (typeof ICON_KINDS)[number];
export const SELECTION_ACTIONS = ["quote", "reply", "side", "copy", "bookmark"] as const;
export type SelectionAction = (typeof SELECTION_ACTIONS)[number];

// Each key on its own: a value this version cannot read (from a newer or older Morphise, or a
// hand edit) falls back to its default instead of failing the whole profile. A key this version does
// not know is kept as it is, so a newer version's new option survives a save here; a new value of a
// key this version knows does not (it is read, and then saved, as the default).
function tolerant<Shape extends z.ZodRawShape>(shape: Shape) {
  const fields = Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, (schema as z.ZodType).catch(undefined)]));
  return z.object(fields as unknown as { [Key in keyof Shape]: z.ZodCatch<Shape[Key]> }).catchall(z.json());
}

// As saved: every key optional, written only when it differs from the default, so older
// Morphise versions that do not know a key are not handed one by default.
export const terminalPaddingValue = z.string().regex(/^(?:0|[1-9]\d?)$/).refine((value) => Number(value) <= 64);

export const polishSchema = tolerant({
  // Paseo's own items restyled to Morphise's chat design (web and desktop, experimental).
  restyle: z.boolean().optional(),
  composerContrast: z.boolean().optional(),
  composerLightFill: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  composerDarkFill: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  roundedSurfaces: z.boolean().optional(),
  quietBorders: z.boolean().optional(),
  terminalPadding: terminalPaddingValue.optional(),
  terminalLineHeight: z.enum(["1.1", "1.25", "1.4"]).optional(),
  terminalFont: z.enum(["maple", "system"]).optional(),
  terminalWeight: z.enum(["400", "500", "600"]).optional(),
  pasteImageNames: z.boolean().optional(),
  stickyQuestions: z.boolean().optional(),
  protectSentMessages: z.boolean().optional(),
  archiveAndNew: z.boolean().optional(),
  workspaceQuestions: z.boolean().optional(),
  smoothScroll: z.boolean().optional(),
  browserAudio: z.enum(["never", "workspaces", "workspaces-and-tabs"]).optional(),
  quickReplies: z.boolean().optional(),
  // The bar over text selected in a chat (web and desktop).
  selection: z.boolean().optional(),
  imageStacks: z.boolean().optional(),
  // New agents get the HTML page tools (on unless turned off).
  html: z.boolean().optional(),
  // Web: a small mark before each link in replies (site logo, globe, or file); on unless turned off.
  linkIcons: z.boolean().optional(),
  // Web: resting on a folded row shows its content in a floating preview.
  hoverPreviews: z.boolean().optional(),
  // Web: copy and cell selection on Paseo's tables.
  tableCopy: z.boolean().optional(),
  // Web: a Run button beside Copy code on shell code blocks in replies (on unless turned off).
  runButtons: z.boolean().optional(),
  // The colours of Morphise's theme (THEME_STYLES in ./theme).
  theme: z.preprocess(themeStyle, z.enum(THEME_STYLE_VALUES).optional()),
  // Web: the app rail's look (RAIL_DESIGNS).
  railDesign: z.enum(RAIL_DESIGNS).optional(),
  // Web: the Minimal rail's icons (RAIL_ICONS).
  railIcons: z.enum(RAIL_ICONS).optional(),
  // Features ported from other plugins, each with its own switch (EXTRAS in ../extras).
  artifacts: z.boolean().optional(),
  folder: z.boolean().optional(),
  a2ui: z.boolean().optional(),
  notes: z.boolean().optional(),
  phoneNotify: z.boolean().optional(),
  // Phone notifications' options: subagents' events, and canceled turns.
  phoneNotifySubagents: z.boolean().optional(),
  phoneNotifyCanceled: z.boolean().optional(),
});
export type PolishSettings = z.output<typeof polishSchema>;

// Each switch's default; a saved value equal to it is removed (older Morphise versions reject keys
// they do not know, so an unchanged profile carries none).
export const POLISH_DEFAULTS: Partial<Record<keyof PolishSettings, unknown>> = { restyle: false, smoothScroll: false, browserAudio: "never", quickReplies: true, selection: true, imageStacks: false, html: true, linkIcons: true, hoverPreviews: false, tableCopy: false, runButtons: true, theme: "morphise", railDesign: "bordered", railIcons: "outlined", artifacts: true, folder: true, a2ui: true, notes: true, phoneNotify: false, phoneNotifySubagents: false, phoneNotifyCanceled: false };

// What the restyle's sub-options and the other fixed choices resolve to; read by code that compares a choice with its
// unchanged value.
export const FIXED_LOOK = { replyWidth: "paseo", floatingRadius: 10, floatingGap: 8, thumbCorners: "rounded" } as const;

// The chat Prefs, as the ported code reads them.
export interface Prefs {
  stickyQuestions?: boolean;
  protectSentMessages?: boolean;
  archiveAndNew?: boolean;
  workspaceQuestions?: boolean;
  tweaks?: Pick<PolishSettings, "composerContrast" | "composerLightFill" | "composerDarkFill" | "roundedSurfaces" | "quietBorders" | "terminalPadding" | "terminalLineHeight" | "terminalFont" | "terminalWeight" | "pasteImageNames">;
  sidebarStatus?: SidebarStatusSettings;
  sidebarIndicatorLayout?: SidebarIndicatorLayout;
  sidebarNavigation: boolean;
  sidebarRail: boolean;
  sidebarRailWidth: 44 | 52 | 60 | 68;
  sidebarRailFill: "empty" | "filled" | RailDesign;
  sidebarRailStyle: "line" | "container";
  sidebarRailIcons: RailIcons;
  sidebarRailIconSize: 14 | 16 | 18 | 20 | 22;
  sidebarRailIconWeight: 1.5 | 2 | 2.25 | 2.5;
  headerDivider: boolean;
  headerButtons: boolean;
  headerHidden: string[];
  headerButtonsTop: 0 | 2 | 4 | 6;
  sidebarNavigationAlignment: "left" | "center" | "right";
  sidebarNavigationFill: "empty" | "filled";
  sidebarToolbarFill: "empty" | "filled";
  sidebarNavigationLayout: "stacked" | "split" | "tiles";
  sidebarNavigationTileHeight: 38 | 42 | 48 | 56 | 64 | 72;
  reasoning: "paseo" | "collapsed" | "expanded";
  commandColors: "expanded" | "always";
  diffWrap: "on" | "off";
  hidden: Hideable[];
  steps: "dim" | "faded" | "soft" | "full";
  density: "compact" | "normal" | "spacious";
  rowIcons: Record<IconKind, "show" | "hide">;
  merge: "on" | "off";
  phoneChat: "on" | "off";
  iconSet: IconSet;
  loader: Loader;
  loaderSize: "s" | "m" | "l";
  loaderSpeed: "slow" | "normal" | "fast";
  loaderDirection: "normal" | "reverse";
  loaderWeight: "thin" | "regular" | "bold";
  loaderCustomColor: string;
  nativeStyle: "design" | "paseo";
  smoothScroll: boolean;
  browserAudio: NonNullable<PolishSettings["browserAudio"]>;
  quickReplies: boolean;
  windowStyle: "paseo" | "flat" | "floating";
  recap: "on" | "off";
  diagrams: "pele" | "mermaid";
  html: "on" | "off";
  theme: (typeof THEME_STYLE_VALUES)[number];
  images: "small" | "large" | "xlarge" | "native";
  imageStacks: "on" | "off";
  imageStackOpen: "hover" | "click";
  richText: Record<Exclude<RichText, "table">, "a" | "b" | "c"> & { table: "a" | "b" | "c" | "d" };
  selection: "on" | "off";
  selectionActions: SelectionAction[];
  failedOpen: boolean;
  syntax: string;
  mergeMin: 2 | 3 | 5;
  diffLineNumbers: boolean;
  thoughtFirstLine: boolean;
  barButtons: "both" | "icons";
  barPosition: "above" | "below";
  // "" is the chat's own model.
  sideModel: string;
  thumbCorners: "rounded" | "square";
  replyWidth: "paseo" | "narrow" | "wide" | "full";
  floatingRadius: 8 | 10 | 16;
  floatingGap: 4 | 8 | 12;
  loaderColor: "paseo" | "accent" | "text" | "muted" | "white";
  pageHeight: 500 | 800 | 0;
  linkTarget: "paseo" | "system";
  linkIcons: "on" | "off";
  linkIconStyle: "site" | "text";
  uiFont: "paseo" | "system";
  // null follows the step sizes.
  textPx: number | null;
  codePx: number | null;
  markdownStyle: "paseo" | "document" | "compact" | "terminal";
  hoverPreviews: boolean;
  hoverDelay: number;
  previewWrap: boolean;
  previewLineNumbers: boolean;
  previewStripes: boolean;
  tableCopy: boolean;
  runButtons: boolean;
  runOutput: "block" | "card";
  runLines: 10 | 15 | 25 | 40;
  runPanelButtons: "icons" | "both";
  runCard: "line" | "hidden";
  runShell: "block" | "login";
  runAutoSend: boolean;
}

// Every option but the feature switches is fixed at one value; the switches come from the saved `chat.polish`.
export function polishPrefs(chat: ChatSettings | undefined): Prefs {
  const polish = chat?.polish ?? {};
  return {
    ...(polish.stickyQuestions ? { stickyQuestions: true } : {}),
    ...(polish.protectSentMessages ? { protectSentMessages: true } : {}),
    ...(polish.archiveAndNew ? { archiveAndNew: true } : {}),
    ...(polish.workspaceQuestions ? { workspaceQuestions: true } : {}),
    ...(polish.composerContrast || polish.roundedSurfaces || polish.quietBorders || polish.terminalPadding || polish.terminalLineHeight || polish.terminalFont || polish.terminalWeight || polish.pasteImageNames ? {
      tweaks: { composerContrast: polish.composerContrast, composerLightFill: polish.composerLightFill, composerDarkFill: polish.composerDarkFill, roundedSurfaces: polish.roundedSurfaces, quietBorders: polish.quietBorders, terminalPadding: polish.terminalPadding, terminalLineHeight: polish.terminalLineHeight, terminalFont: polish.terminalFont, terminalWeight: polish.terminalWeight, pasteImageNames: polish.pasteImageNames },
    } : {}),
    sidebarStatus: undefined,
    sidebarIndicatorLayout: { size: 12 },
    sidebarNavigation: true,
    sidebarRail: true,
    sidebarRailWidth: 44,
    sidebarRailFill: polish.railDesign ?? "bordered",
    sidebarRailStyle: "line",
    sidebarRailIcons: polish.railIcons ?? "outlined",
    sidebarRailIconSize: 16,
    sidebarRailIconWeight: 1.5,
    headerDivider: false,
    headerButtons: true,
    headerHidden: ["editor", "git", "plugin:Remind me", "explorer"],
    headerButtonsTop: 6,
    sidebarNavigationAlignment: "center",
    sidebarNavigationFill: "filled",
    sidebarToolbarFill: "filled",
    sidebarNavigationLayout: "tiles",
    sidebarNavigationTileHeight: 42,
    reasoning: "collapsed",
    commandColors: "always",
    diffWrap: "on",
    hidden: [],
    steps: "full",
    density: "normal",
    rowIcons: { steps: "show", tool: "show", thought: "show" },
    merge: "on",
    phoneChat: "on",
    iconSet: "lucide",
    loader: "arc",
    loaderSize: "s",
    loaderSpeed: "normal",
    loaderDirection: "normal",
    loaderWeight: "regular",
    loaderCustomColor: "",
    smoothScroll: polish.smoothScroll === true,
    browserAudio: polish.browserAudio ?? "never",
    quickReplies: polish.quickReplies !== false,
    nativeStyle: polish.restyle === true ? "design" : "paseo",
    windowStyle: "paseo",
    recap: recapOn(chat) ? "on" : "off",
    diagrams: "mermaid",
    html: pagesOn(polish) ? "on" : "off",
    theme: polishSchema.shape.theme.parse(themeStyle(polish.theme)) ?? "morphise",
    images: "small",
    imageStacks: polish.imageStacks === true ? "on" : "off",
    imageStackOpen: "hover",
    richText: { quote: "a", table: "d", code: "a", inline: "a", heading: "a", list: "a", callout: "a", rule: "a" },
    selection: polish.selection === false ? "off" : "on",
    selectionActions: [...SELECTION_ACTIONS],
    failedOpen: true,
    syntax: "one-dark-darker-mariana",
    mergeMin: 2,
    diffLineNumbers: true,
    thoughtFirstLine: false,
    barButtons: "both",
    barPosition: "above",
    sideModel: "",
    thumbCorners: FIXED_LOOK.thumbCorners,
    replyWidth: FIXED_LOOK.replyWidth,
    floatingRadius: FIXED_LOOK.floatingRadius,
    floatingGap: FIXED_LOOK.floatingGap,
    loaderColor: "paseo",
    pageHeight: 0,
    linkTarget: "paseo",
    linkIcons: polish.linkIcons === false ? "off" : "on",
    linkIconStyle: "site",
    uiFont: "paseo",
    textPx: null,
    codePx: null,
    markdownStyle: "paseo",
    hoverPreviews: polish.hoverPreviews === true,
    hoverDelay: 1,
    previewWrap: true,
    previewLineNumbers: true,
    previewStripes: false,
    tableCopy: polish.tableCopy === true,
    runButtons: polish.runButtons !== false,
    runOutput: "block",
    runLines: 15,
    runPanelButtons: "icons",
    runCard: "line",
    runShell: "block",
    runAutoSend: true,
  };
}
