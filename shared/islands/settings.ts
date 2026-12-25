// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): shared/settings.ts
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const SPACINGS = ["snug", "comfortable", "airy", "custom"] as const;
export type Spacing = (typeof SPACINGS)[number];
/** The space around each panel in px; Custom takes any whole number up to `MAX_SPACING`. */
const SPACING_PX: Record<Exclude<Spacing, "custom">, number> = { snug: 6, comfortable: 10, airy: 16 };
export const MAX_SPACING = 32;

/** Kept on this device: a laptop and a big monitor want different gaps. Everything starts off, so Paseo's layout stays as it is. */
export const islandSettings = defineSettings({
  id: "islands",
  scope: "device",
  version: 1,
  schema: z.object({
    /** The sidebar, the workspace and the files panel float as rounded panels. */
    layout: z.boolean().default(false),
    spacing: z.enum(SPACINGS).catch("comfortable").default("comfortable"),
    /** Used while `spacing` is Custom. */
    customSpacing: z.number().int().min(0).max(MAX_SPACING).catch(12).default(12),
    /** Paseo's New workspace shortcut, button and project rows open a dialog instead of its page. */
    dialog: z.boolean().default(false),
  }),
});
export type IslandValues = z.output<typeof islandSettings.schema>;
export const islandGap = (values: Pick<IslandValues, "spacing" | "customSpacing">): number => values.spacing === "custom" ? values.customSpacing : SPACING_PX[values.spacing];
