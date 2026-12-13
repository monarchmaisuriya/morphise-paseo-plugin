import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { contributionId, label, type Profile, profileSchema, RESERVED_COMMAND_PREFIX, RESERVED_SLASH_COMMANDS, uniqueBy } from "./profile";

const MAX_LAYOUTS = 10;
const MAX_PROMPTS = 200;

const layoutSchema = z.strictObject({ id: contributionId, name: label, profile: profileSchema.prefault({}) });

const promptSchema = z.strictObject({
  id: contributionId,
  title: label,
  text: z.string().min(1, "Write the prompt text").max(10_000, "At most 10,000 characters"),
  starred: z.boolean().default(false),
});

// The one stored settings document: every named layout, which one applies, and the prompts that
// all layouts share. Options Settings no longer offers are dropped before the strict schema reads a document, so one
// saved before they were removed stays valid.
export const documentSchema = z.preprocess((values) => withoutRemovedInLayouts(values), z
  .strictObject({
    activeLayout: contributionId.default("default"),
    layouts: z
      .array(layoutSchema)
      .min(1)
      .max(MAX_LAYOUTS)
      .superRefine(uniqueBy("id", "id"))
      .prefault([{ id: "default", name: "Default" }]),
    prompts: z.array(promptSchema).max(MAX_PROMPTS).superRefine(uniqueBy("id", "id")).default([]),
  })
  .superRefine((document, context) => {
    if (!document.layouts.some((layout) => layout.id === document.activeLayout)) {
      context.addIssue({ code: "custom", path: ["activeLayout"], message: `No layout has the id "${document.activeLayout}"` });
    }
  }));

export type ProfileDocument = z.infer<typeof documentSchema>;
export type Layout = ProfileDocument["layouts"][number];
export type Prompt = ProfileDocument["prompts"][number];

export const EMPTY_DOCUMENT: ProfileDocument = documentSchema.parse({});

// The schema guarantees the active layout exists, so a miss here is a programming error.
export function activeProfile(document: ProfileDocument): Profile {
  const layout = document.layouts.find((item) => item.id === document.activeLayout);
  if (!layout) throw new Error(`Morphise document has no layout "${document.activeLayout}"`);
  return layout.profile;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

const reservedSlashCommandNames: readonly unknown[] = Object.values(RESERVED_SLASH_COMMANDS);

// Version 2 reserves names that version 1 allowed, and version 3 reserves more slash commands.
// Items using them are renamed, not dropped, so the upgrade keeps them.
function freeReservedNames(profile: unknown): unknown {
  const root = record(profile);
  if (!root) return profile;
  const renameIds = (items: unknown) =>
    Array.isArray(items)
      ? items.map((item) => {
          const entry = record(item);
          return typeof entry?.id === "string" && entry.id.startsWith(RESERVED_COMMAND_PREFIX) ? { ...entry, id: `custom-${entry.id}` } : item;
        })
      : items;
  const next: Record<string, unknown> = { ...root };
  if (Array.isArray(root.commandCenter)) next.commandCenter = renameIds(root.commandCenter);
  const header = record(root.header);
  if (header) next.header = { ...header, buttons: renameIds(header.buttons) };
  const composer = record(root.composer);
  if (composer) next.composer = { ...composer, pills: renameIds(composer.pills), controls: renameIds(composer.controls) };
  if (Array.isArray(root.slashCommands)) {
    const names = root.slashCommands.map((command) => record(command)?.name);
    next.slashCommands = root.slashCommands.map((command) => {
      const entry = record(command);
      if (!entry || !reservedSlashCommandNames.includes(entry.name)) return command;
      let name = `${entry.name}-custom`;
      for (let index = 2; names.includes(name); index++) name = `${entry.name}-custom-${index}`;
      names.push(name);
      return { ...entry, name };
    });
  }
  return next;
}

// Version 1 stored the profile itself. It becomes the only layout, unchanged; the schema then
// fills the new fields with their defaults. Version 2 stored this document; only its layouts'
// profiles change. Versions 3 and 4 profiles may hold options Settings no longer offers; they are dropped.
export function migrateDocument(values: unknown, fromVersion: number): unknown {
  if (fromVersion === 1) return withoutRemovedInLayouts({ activeLayout: "default", layouts: [{ id: "default", name: "Default", profile: freeReservedNames(values) }], prompts: [] });
  if (fromVersion === 2) {
    const document = record(values);
    if (!document || !Array.isArray(document.layouts)) return values;
    const layouts = document.layouts.map((layout) => {
      const entry = record(layout);
      return entry ? { ...entry, profile: freeReservedNames(entry.profile) } : layout;
    });
    return withoutRemovedInLayouts({ ...document, layouts });
  }
  if (fromVersion === 3 || fromVersion === 4) return withoutRemovedInLayouts(values);
  throw new Error(`Morphise cannot upgrade a profile saved as settings version ${fromVersion}`);
}

/**
 * Profile options Settings no longer offers, as dotted paths; each one's behaviour is fixed at the value the current setup
 * uses. The profile schemas reject keys they do not know, so these are dropped from every document before it is read.
 */
export const REMOVED_PROFILE_OPTIONS: readonly string[] = [
  "theme",
  "style",
  "timeline",
  "reminders.presets",
  ...["density", "details", "rowActions", "filterBar", "pinnedFirst", "counts", "rowLimit", "showAgents", "agentsFor", "rowStyle", "titleSource", "show", "chatRows", "reminderRows", "reminderCollapse", "showSubAgents", "subAgentRows", "singleChat", "singleSubAgent"].map((key) => `sidebar.view.${key}`),
  ...["show", "doneSeconds", "scope", "startFolded", "hideCompleted", "maxSteps", "progress"].map((key) => `sidebar.view.steps.${key}`),
  ...["toolCalls", "hideFinished", "reasoning", "fold", "foldByKind", "foldMinLines", "outputLines", "codeLines", "wrap", "labels", "paths", "commandColors", "strength", "accent", "textSize", "codeSize", "density", "timestamps", "notices", "images", "phones", "web"].map((key) => `chat.${key}`),
  ...["sidebarStatus", "sidebarIndicatorLayout", "sidebarNavigation", "sidebarRail", "sidebarRailWidth", "sidebarRailFill", "sidebarRailStyle", "sidebarRailIconSize", "sidebarRailIconWeight", "headerDivider", "headerButtons", "headerHidden", "headerButtonsTop", "sidebarNavigationAlignment", "sidebarNavigationFill", "sidebarToolbarFill", "sidebarNavigationLayout", "sidebarNavigationTileHeight", "merge", "rowIcons", "failedOpen", "images", "imageStackOpen", "selectionActions", "timelineMode", "window", "loader", "loaderSize", "loaderSpeed", "loaderDirection", "loaderWeight", "loaderCustomColor", "richText", "diagrams", "iconSet", "syntax", "mergeMin", "diffLineNumbers", "thoughtFirstLine", "barButtons", "barPosition", "sideModel", "thumbCorners", "replyWidth", "floatingRadius", "floatingGap", "loaderColor", "pageHeight", "linkTarget", "linkIconStyle", "uiFont", "textPx", "codePx", "markdownStyle", "hoverDelay", "previewWrap", "previewLineNumbers", "previewStripes", "runOutput", "runLines", "runPanelButtons", "runCard", "runShell", "runAutoSend"].map((key) => `chat.polish.${key}`),
];

function withoutRemovedOptions(profile: unknown): unknown {
  const copy = structuredClone(record(profile));
  if (!copy) return profile;
  for (const path of REMOVED_PROFILE_OPTIONS) {
    const keys = path.split(".");
    const parents = keys.slice(0, -1).reduce<Record<string, unknown>[]>((chain, key) => {
      const next = record(chain.at(-1)?.[key]);
      return next && chain.length === keys.indexOf(key) + 1 ? [...chain, next] : chain;
    }, [copy]);
    if (parents.length !== keys.length) continue;
    delete parents.at(-1)![keys.at(-1)!];
    // An optional section left empty by the removal goes too, so the document reads as it did before the option existed.
    for (let depth = parents.length - 1; depth > 0 && Object.keys(parents[depth]!).length === 0; depth--) delete parents[depth - 1]![keys[depth - 1]!];
  }
  return copy;
}

function withoutRemovedInLayouts(values: unknown): unknown {
  const document = record(values);
  if (!document || !Array.isArray(document.layouts)) return values;
  return { ...document, layouts: document.layouts.map((layout) => {
    const entry = record(layout);
    return entry ? { ...entry, profile: withoutRemovedOptions(entry.profile) } : layout;
  }) };
}

export const profileSettings = defineSettings({
  id: "profile",
  scope: "host",
  version: 5,
  schema: documentSchema,
  migrate: migrateDocument,
});
