import { z } from "zod";
import type { ChatSettings } from "../chat-view";
import { effectiveTimeline, recapOn } from "../chat-view";
import { sidebarStatusSchema, sidebarIndicatorLayoutSchema, type SidebarIndicatorLayout, type SidebarStatusSettings } from "./sidebar-status";

// Morphise's chat preferences (ported code, credits in NOTICE.md), kept in Morphise's
// profile. Options Morphise already had keep their Morphise key (one owner each); the rest live in
// `chat.polish`. `polishPrefs` gives the ported code its `Prefs` shape.

// Pages (html_render) are on unless turned off: a profile stores no key for on (the default, removed when saved) and
// `false` for off. The one rule every reader of the switch uses.
export function pagesOn(polish: { html?: boolean } | undefined): boolean {
  return polish?.html !== false;
}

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

const variant = z.enum(["a", "b", "c"]);
const shown = z.enum(["show", "hide"]);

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
export const polishSchema = tolerant({
  sidebarStatus: sidebarStatusSchema.optional(),
  sidebarIndicatorLayout: sidebarIndicatorLayoutSchema.optional(),
  sidebarNavigation: z.boolean().optional(),
  // Paseo's header navigation as a narrow icon column beside the list (desktop and web).
  sidebarRail: z.boolean().optional(),
  sidebarRailWidth: z.union([z.literal(44), z.literal(52), z.literal(60), z.literal(68)]).optional(),
  sidebarRailFill: z.enum(["empty", "bordered", "filled"]).optional(),
  // The rail column as a 1px line beside the list, or a filled rounded container.
  sidebarRailStyle: z.enum(["line", "container"]).optional(),
  // The rail's icons: size in px and stroke weight.
  sidebarRailIconSize: z.union([z.literal(14), z.literal(16), z.literal(18), z.literal(20), z.literal(22)]).optional(),
  sidebarRailIconWeight: z.union([z.literal(1.5), z.literal(2), z.literal(2.25), z.literal(2.5)]).optional(),
  // Paseo's screen header: the rule under it and its buttons on the right (unset shows both).
  headerDivider: z.boolean().optional(),
  headerButtons: z.boolean().optional(),
  // Single header buttons hidden: built-in ones by id (scripts, editor, git, explorer), plugin ones as "plugin:<title>".
  headerHidden: z.array(z.string().min(1).max(120)).max(40).optional(),
  // Extra space above the header's buttons, in px.
  headerButtonsTop: z.union([z.literal(0), z.literal(2), z.literal(4), z.literal(6)]).optional(),
  sidebarNavigationAlignment: z.enum(["left", "center", "right"]).optional(),
  sidebarNavigationFill: z.enum(["empty", "filled"]).optional(),
  sidebarToolbarFill: z.enum(["empty", "filled"]).optional(),
  sidebarNavigationLayout: z.enum(["stacked", "split", "tiles"]).optional(),
  sidebarNavigationTileHeight: z.union([z.literal(36).transform(() => 38 as const), z.literal(38), z.literal(42), z.literal(48), z.literal(56), z.literal(64), z.literal(72), z.literal(88).transform(() => 72 as const)]).optional(),
  // Thoughts and tool calls between two replies folded into one row.
  merge: z.boolean().optional(),
  rowIcons: z.strictObject({ steps: shown.optional(), tool: shown.optional(), thought: shown.optional() }).optional(),
  // Failed calls start open (true, the default) or follow the fold rules like any other.
  failedOpen: z.boolean().optional(),
  // Image-only replies as thumbnails (needs the daemon's image library), or Paseo's images.
  images: z.enum(["native", "small", "large", "xlarge"]).optional(),
  imageStacks: z.boolean().optional(),
  imageStackOpen: z.enum(["hover", "click"]).optional(),
  // The bar over text selected in a chat (web and desktop); unset shows every action.
  selection: z.boolean().optional(),
  selectionActions: z.array(z.enum(SELECTION_ACTIONS)).max(SELECTION_ACTIONS.length).optional(),
  // Paseo's own items restyled to Morphise's chat design (web and desktop, experimental).
  restyle: z.boolean().optional(),
  timelineMode: z.enum(["custom", "simple", "standard", "detailed"]).optional(),
  window: z.enum(["paseo", "flat", "floating"]).optional(),
  loader: z.enum(LOADERS).optional(),
  loaderSize: z.enum(["s", "m", "l"]).optional(),
  loaderSpeed: z.enum(["slow", "normal", "fast"]).optional(),
  loaderDirection: z.enum(["normal", "reverse"]).optional(),
  loaderWeight: z.enum(["thin", "regular", "bold"]).optional(),
  loaderCustomColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  richText: z.strictObject({ quote: variant.optional(), table: z.enum(["a", "b", "c", "d"]).optional(), code: variant.optional(), inline: variant.optional(), heading: variant.optional(), list: variant.optional(), callout: variant.optional(), rule: variant.optional() }).optional(),
  diagrams: z.enum(["mermaid", "pele"]).optional(),
  iconSet: z.enum(["lucide", ...ICON_SETS]).optional(),
  // New agents get the HTML page tools (off unless turned on).
  html: z.boolean().optional(),
  // Code colours for commands, diffs and JSON: a highlight theme id, or "plain".
  syntax: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
  // Merged steps: a run shorter than this stays as separate rows.
  mergeMin: z.union([z.literal(2), z.literal(3), z.literal(5)]).optional(),
  diffLineNumbers: z.boolean().optional(),
  // A folded thought row shows its first line after "Thought".
  thoughtFirstLine: z.boolean().optional(),
  // The selection bar: icons with labels or icons only, above or below the selection, and the
  // side chat's model ("" is the chat's own; otherwise a model id as the provider names it).
  barButtons: z.enum(["both", "icons"]).optional(),
  barPosition: z.enum(["above", "below"]).optional(),
  sideModel: z.string().regex(/^[A-Za-z0-9._:/@-]{1,80}$/, "Expected a model id such as claude-sonnet-4-6").optional(),
  thumbCorners: z.enum(["rounded", "square"]).optional(),
  // Restyle only: the chat column's width, the floating window's corner radius and gap, and the
  // working indicator's colour.
  replyWidth: z.enum(["paseo", "narrow", "wide", "full"]).optional(),
  floatingRadius: z.union([z.literal(8), z.literal(10), z.literal(16)]).optional(),
  floatingGap: z.union([z.literal(4), z.literal(8), z.literal(12)]).optional(),
  loaderColor: z.enum(["paseo", "accent", "text", "muted", "white"]).optional(),
  // HTML pages taller than this scroll inside their frame; 0 (the default, as in 0.16) is no limit.
  pageHeight: z.union([z.literal(500), z.literal(800), z.literal(0)]).optional(),
  // Where links Morphise opens go on Paseo's desktop app: its workspace browser (the default) or the system browser.
  linkTarget: z.enum(["paseo", "system"]).optional(),
  // Web: a small mark before each link in replies (site logo, globe, or file); on unless turned off.
  linkIcons: z.boolean().optional(),
  // How link marks look: web links show the site's own icon (the default), or every mark is drawn in the text colour.
  linkIconStyle: z.enum(["site", "text"]).optional(),
  // Web: Paseo's prompts and replies in the system font ("Chat font" text, when set, wins).
  uiFont: z.enum(["paseo", "system"]).optional(),
  // Exact sizes for Morphise's rows, in px; unset follows "Text size" and "Code size".
  textPx: z.int().min(9).max(20).optional(),
  codePx: z.int().min(10).max(22).optional(),
  // Web: a reading style for Paseo's replies, in CSS only (Paseo still draws them).
  markdownStyle: z.enum(["paseo", "document", "compact", "terminal"]).optional(),
  // Web: resting on a folded row shows its content after `hoverDelay` seconds.
  hoverPreviews: z.boolean().optional(),
  hoverDelay: z.number().min(0).max(10).optional(),
  previewWrap: z.boolean().optional(),
  previewLineNumbers: z.boolean().optional(),
  previewStripes: z.boolean().optional(),
  // Web: copy and cell selection on Paseo's tables.
  tableCopy: z.boolean().optional(),
  // Web: a Run button beside Copy code on shell code blocks in replies (on unless turned off).
  runButtons: z.boolean().optional(),
  // Web: where a Run button's output shows (under its code block, or only in the chat's card), how many
  // lines the panel under the block shows before it scrolls, its buttons, and whether the chat's card
  // still shows as one line while the panel does.
  runOutput: z.enum(["block", "card"]).optional(),
  runLines: z.union([z.literal(10), z.literal(15), z.literal(25), z.literal(40)]).optional(),
  runPanelButtons: z.enum(["icons", "both"]).optional(),
  runCard: z.enum(["line", "hidden"]).optional(),
  // The shell a Run button uses: the one the block's fence names (```bash runs in bash), or always the
  // login shell. `/run` always uses the login shell.
  runShell: z.enum(["block", "login"]).optional(),
  // Every run that ends on its own (exit 0, a failed exit, or a command that couldn't start) goes to the chat's agent as
  // Send would send it. Off unless turned on; runs the user stops are never sent.
  runAutoSend: z.boolean().optional(),
});
export type PolishSettings = z.output<typeof polishSchema>;

// Each option's default; a saved value equal to it is removed (older Morphise versions reject keys
// they do not know, so an unchanged profile carries none).
export const POLISH_DEFAULTS: Partial<Record<keyof PolishSettings, unknown>> = { mergeMin: 2, diffLineNumbers: true, thoughtFirstLine: false, barButtons: "both", barPosition: "above", sideModel: "", thumbCorners: "rounded", replyWidth: "paseo", floatingRadius: 10, floatingGap: 8, loaderColor: "paseo", loaderSpeed: "normal", loaderDirection: "normal", loaderWeight: "regular", loaderCustomColor: "", pageHeight: 0, uiFont: "paseo", markdownStyle: "paseo", hoverPreviews: false, hoverDelay: 1, previewWrap: true, previewLineNumbers: true, previewStripes: false, tableCopy: false, runButtons: true, runOutput: "block", runLines: 15, runPanelButtons: "icons", runCard: "line", runShell: "block", runAutoSend: false, merge: true, failedOpen: true, images: "native", imageStacks: false, imageStackOpen: "hover", selection: true, restyle: false, window: "paseo", loader: "dots", loaderSize: "s", diagrams: "mermaid", iconSet: "lucide", html: true, syntax: "one-dark-darker-mariana" };

// The chat Prefs, as the ported code reads them.
export interface Prefs {
  sidebarStatus?: SidebarStatusSettings;
  sidebarIndicatorLayout?: SidebarIndicatorLayout;
  sidebarNavigation: boolean;
  sidebarRail: boolean;
  sidebarRailWidth: 44 | 52 | 60 | 68;
  sidebarRailFill: "empty" | "bordered" | "filled";
  sidebarRailStyle: "line" | "container";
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
  windowStyle: "paseo" | "flat" | "floating";
  recap: "on" | "off";
  diagrams: "pele" | "mermaid";
  html: "on" | "off";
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

const hidden = (kinds: readonly string[] | undefined): Hideable[] => HIDEABLE.filter((kind) => kinds?.includes(kind));

export function polishPrefs(chat: ChatSettings | undefined): Prefs {
  chat = effectiveTimeline(chat);
  const polish = chat?.polish ?? {};
  const icon = (kind: IconKind) => (chat?.labels === "label" ? "hide" : polish.rowIcons?.[kind] ?? "show");
  return {
    sidebarStatus: polish.sidebarStatus,
    sidebarIndicatorLayout: polish.sidebarIndicatorLayout,
    sidebarNavigation: polish.sidebarNavigation !== false,
    sidebarRail: polish.sidebarRail === true,
    sidebarRailWidth: polish.sidebarRailWidth ?? 52,
    sidebarRailFill: polish.sidebarRailStyle === "container" ? "empty" : polish.sidebarRailFill ?? "empty",
    sidebarRailStyle: polish.sidebarRailStyle ?? "line",
    sidebarRailIconSize: polish.sidebarRailIconSize ?? 18,
    sidebarRailIconWeight: polish.sidebarRailIconWeight ?? 2.25,
    headerDivider: polish.headerDivider !== false,
    headerButtons: polish.headerButtons !== false,
    headerHidden: polish.headerHidden ? [...polish.headerHidden] : [],
    headerButtonsTop: polish.headerButtonsTop ?? 2,
    sidebarNavigationAlignment: polish.sidebarNavigationAlignment ?? "left",
    sidebarNavigationFill: polish.sidebarNavigationFill ?? "empty",
    sidebarToolbarFill: polish.sidebarToolbarFill ?? "empty",
    sidebarNavigationLayout: polish.sidebarNavigationLayout ?? "stacked",
    sidebarNavigationTileHeight: polish.sidebarNavigationTileHeight ?? 48,
    reasoning: chat?.reasoning === "fold" ? "collapsed" : chat?.reasoning === "expand" ? "expanded" : "paseo",
    commandColors: chat?.commandColors === false ? "expanded" : "always",
    diffWrap: chat?.wrap === false ? "off" : "on",
    hidden: hidden(chat?.hideFinished),
    steps: chat?.strength ?? "full",
    density: chat?.density ?? "normal",
    rowIcons: { steps: icon("steps"), tool: icon("tool"), thought: icon("thought") },
    merge: polish.merge === false ? "off" : "on",
    phoneChat: chat?.phones === "paseo" ? "off" : "on",
    iconSet: polish.iconSet ?? "lucide",
    // The dot ring's place is taken by the arc: a faint ring with one bright quarter turning round it.
    loader: polish.loader === "dotring" ? "arc" : polish.loader ?? "dots",
    loaderSize: polish.loaderSize ?? "s",
    loaderSpeed: polish.loaderSpeed ?? "normal",
    loaderDirection: polish.loaderDirection ?? "normal",
    loaderWeight: polish.loaderWeight ?? "regular",
    loaderCustomColor: polish.loaderCustomColor ?? "",
    nativeStyle: polish.restyle === true ? "design" : "paseo",
    windowStyle: polish.window ?? "paseo",
    recap: recapOn(chat) ? "on" : "off",
    diagrams: polish.diagrams ?? "mermaid",
    html: pagesOn(polish) ? "on" : "off",
    images: polish.images ?? "native",
    imageStacks: polish.imageStacks === true ? "on" : "off",
    imageStackOpen: polish.imageStackOpen ?? "hover",
    richText: { quote: "a", table: "a", code: "a", inline: "a", heading: "a", list: "a", callout: "a", rule: "a", ...polish.richText },
    selection: polish.selection === false ? "off" : "on",
    selectionActions: polish.selectionActions ? [...polish.selectionActions] : [...SELECTION_ACTIONS],
    failedOpen: polish.failedOpen !== false,
    syntax: polish.syntax ?? "one-dark-darker-mariana",
    mergeMin: polish.mergeMin ?? 2,
    diffLineNumbers: polish.diffLineNumbers !== false,
    thoughtFirstLine: polish.thoughtFirstLine === true,
    barButtons: polish.barButtons ?? "both",
    barPosition: polish.barPosition ?? "above",
    sideModel: polish.sideModel ?? "",
    thumbCorners: polish.thumbCorners ?? "rounded",
    replyWidth: polish.replyWidth ?? "paseo",
    floatingRadius: polish.floatingRadius ?? 10,
    floatingGap: polish.floatingGap ?? 8,
    loaderColor: polish.loaderColor ?? "paseo",
    pageHeight: polish.pageHeight ?? 0,
    linkTarget: polish.linkTarget ?? "paseo",
    linkIcons: polish.linkIcons === false ? "off" : "on",
    linkIconStyle: polish.linkIconStyle ?? "site",
    uiFont: polish.uiFont ?? "paseo",
    textPx: polish.textPx ?? null,
    codePx: polish.codePx ?? null,
    markdownStyle: polish.markdownStyle ?? "paseo",
    hoverPreviews: polish.hoverPreviews === true,
    hoverDelay: Math.round((polish.hoverDelay ?? 1) * 10) / 10,
    previewWrap: polish.previewWrap !== false,
    previewLineNumbers: polish.previewLineNumbers !== false,
    previewStripes: polish.previewStripes === true,
    tableCopy: polish.tableCopy === true,
    runButtons: polish.runButtons !== false,
    runOutput: polish.runOutput ?? "block",
    runLines: polish.runLines ?? 15,
    runPanelButtons: polish.runPanelButtons ?? "icons",
    runCard: polish.runCard ?? "line",
    runShell: polish.runShell ?? "block",
    runAutoSend: polish.runAutoSend === true,
  };
}
