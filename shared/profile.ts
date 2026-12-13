import { z } from "zod";
import { actionSchema } from "./actions";
import { polishSchema } from "./polish/prefs";

const MAX_ITEMS = 50;

// Paseo rejects contribution ids outside this pattern, so the profile rejects them first.
export const contributionId = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "Expected lowercase letters, digits and hyphens, starting with a letter")
  .max(64);
const icon = z.string().min(1, "Required: a Lucide icon name such as BookOpen").max(64, "At most 64 characters");
export const label = z.string().min(1, "Required").max(80, "At most 80 characters");

export function uniqueBy<Item>(key: keyof Item & string, noun: string) {
  return (items: Item[], context: z.RefinementCtx) => {
    const seen = new Set<unknown>();
    items.forEach((item, index) => {
      const value = item[key];
      if (seen.has(value)) {
        context.addIssue({
          code: "custom",
          path: [index, key],
          message: `Duplicate ${noun} "${String(value)}"; ${noun}s must be unique in this list`,
        });
      }
      seen.add(value);
    });
  };
}

function list<Schema extends z.ZodType<{ id: string }>>(item: Schema) {
  return z.array(item).max(MAX_ITEMS).superRefine(uniqueBy<z.infer<Schema>>("id", "id")).default([]);
}

// Morphise registers its own reminder and layout commands under this prefix.
export const RESERVED_COMMAND_PREFIX = "morphise-";

// Ids Morphise uses for its own pills and Command Center items.
const ownId = contributionId.refine((id) => !id.startsWith(RESERVED_COMMAND_PREFIX), {
  message: `Ids starting with "${RESERVED_COMMAND_PREFIX}" are reserved for Morphise's own items`,
});

// The slash commands Morphise registers itself; a profile command cannot take these names.
export const RESERVED_SLASH_COMMANDS = { remind: "remind", task: "task", bookmark: "bookmark", run: "run" } as const;
const reservedSlashCommandNames: readonly string[] = Object.values(RESERVED_SLASH_COMMANDS);

const rowSchema = z.strictObject({ id: contributionId, label, icon, action: actionSchema });

const menuEntrySchema = z.strictObject({ id: contributionId, title: label, icon: icon.optional(), action: actionSchema });

const buttonBase = { id: ownId, title: label, icon, label: label.optional() };
const buttonSchema = z.union([
  z.strictObject({ ...buttonBase, action: actionSchema }),
  z.strictObject({
    ...buttonBase,
    menu: z.array(menuEntrySchema).min(1).max(MAX_ITEMS).superRefine(uniqueBy("id", "id")),
  }),
]);

const controlSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("action"), id: ownId, title: label, icon, action: actionSchema }),
  z.strictObject({
    kind: z.literal("toggle"),
    id: ownId,
    title: label,
    icon,
    metadataKey: z.string().min(1).max(200),
  }),
  z.strictObject({
    kind: z.literal("select"),
    id: ownId,
    title: label,
    icon,
    target: z.enum(["model", "mode", "thinking"]),
    options: z
      .array(z.strictObject({ label, value: z.string().min(1).max(200) }))
      .min(1)
      .max(MAX_ITEMS),
  }),
]);

const slashCommandSchema = z.strictObject({
  name: contributionId.refine((name) => !reservedSlashCommandNames.includes(name), { error: (issue) => `"/${String(issue.input)}" is one of Morphise's own commands` }),
  description: label,
  argumentHint: z.string().max(80),
  action: actionSchema,
});

const commandCenterSchema = z.strictObject({
  id: ownId,
  title: label,
  icon,
  keywords: z.array(z.string().min(1).max(40)).max(20).optional(),
  action: actionSchema,
});

const presetSchema = z.strictObject({
  id: contributionId,
  label,
  isolation: z.enum(["local", "worktree"]).optional(),
  metadata: z.record(z.string(), z.json()).optional(),
});

export const TIMELINE_ITEM_TYPES = [
  "user_message",
  "assistant_message",
  "reasoning",
  "tool_call",
  "todo",
  "notification",
  "error",
  "compaction",
] as const;

// Paseo's own workspace statuses, in the priority order its app uses (needs_input is a pending
// permission request; waiting is an idle agent waiting on background work or other agents, Paseo 0.21;
// attention is a finished turn the user has not looked at yet).
export const INDICATORS = ["needs_input", "failed", "running", "waiting", "attention", "done"] as const;
export type Indicator = (typeof INDICATORS)[number];

// An order saved before Paseo 0.21 has no "waiting": it goes right after "running", which it sits beside in Paseo.
const withWaiting = (order: unknown) => Array.isArray(order) && order.length === INDICATORS.length - 1 && !order.includes("waiting") && order.includes("running")
  ? order.flatMap((status) => (status === "running" ? ["running", "waiting"] : [status]))
  : order;

const statusOrderSchema = z
  .preprocess(withWaiting, z.array(z.enum(INDICATORS)))
  .refine((order) => order.length === INDICATORS.length && new Set(order).size === INDICATORS.length, {
    message: "Expected each status exactly once",
  })
  .default([...INDICATORS]);

const viewSchema = z
  .strictObject({
    enabled: z.boolean().default(true),
    // What the view lists: workspaces, or every chat on its own row.
    list: z.enum(["workspaces", "chats"]).default("workspaces"),
    // "activity" groups by when a workspace was last used: Today, Yesterday, This week, Earlier.
    // "custom" groups projects into the user's own groups (the `project-groups` document).
    groupBy: z.enum(["project", "label", "status", "activity", "custom", "none"]).default("project"),
    // "created" newest first; "statusChanged" most recent status change first; "changes" most
    // changed lines first.
    orderBy: z.enum(["status", "activity", "name", "created", "statusChanged", "changes"]).default("activity"),
    // Breaks ties left by orderBy.
    thenBy: z.enum(["activity", "name"]).default("activity"),
    statusOrder: statusOrderSchema,
    // Archive workspaces marked done `days` ago. Off when unset. Never archives work git could
    // lose. Merged pull requests are Paseo's own "Archive merged PR workspaces" setting.
    autoArchive: z.strictObject({ days: z.int().min(1).max(90) }).optional(),
    // The open chat's steps card (shown when unset), and where it shows (see shared/steps.ts stepsOptions).
    stepsCard: z.boolean().optional(),
    steps: z.strictObject({ position: z.enum(["footer", "bottom", "top", "chat"]).optional() }).optional(),
  })
  .prefault({});

// A reminder can be at most a week away, so none is open-ended.
export const MAX_REMINDER_MINUTES = 7 * 24 * 60;

const remindersSchema = z
  .strictObject({
    sound: z.boolean().default(true),
    desktopNotification: z.boolean().default(true),
  })
  .prefault({});

export const profileSchema = z.strictObject({
  sidebar: z
    .strictObject({
      headerRows: list(rowSchema),
      footerRows: list(rowSchema),
      view: viewSchema,
    })
    .prefault({}),
  header: z.strictObject({ buttons: list(buttonSchema) }).prefault({}),
  composer: z.strictObject({ pills: list(buttonSchema), controls: list(controlSchema) }).prefault({}),
  slashCommands: z
    .array(slashCommandSchema)
    .max(MAX_ITEMS)
    .superRefine(uniqueBy("name", "name"))
    .default([]),
  commandCenter: list(commandCenterSchema),
  newWorkspace: z.strictObject({ presets: list(presetSchema) }).prefault({}),
  // How chat rows are drawn (see shared/chat-view.ts). Optional with no default, so a profile
  // nobody changed here stays readable by 0.12, which rejects keys it does not know.
  chat: z
    .strictObject({
      enabled: z.boolean().optional(),
      recap: z.boolean().optional(),
      // Chat options that Morphise had no key for (see shared/polish/prefs.ts).
      polish: polishSchema.optional().catch(undefined),
    })
    .optional(),
  reminders: remindersSchema,
});

export type Profile = z.infer<typeof profileSchema>;

export const EMPTY_PROFILE: Profile = profileSchema.parse({});
