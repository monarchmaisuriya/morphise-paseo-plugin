// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): shared/settings.ts
import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const SPACINGS = ["snug", "comfortable", "airy"] as const;
export type Spacing = (typeof SPACINGS)[number];

/** Kept on this device: a laptop and a big monitor want different gaps. Everything starts off, so Paseo's layout stays as it is. */
export const islandSettings = defineSettings({
  id: "islands",
  scope: "device",
  version: 1,
  schema: z.object({
    /** The sidebar, the workspace and the files panel float as rounded panels. */
    layout: z.boolean().default(false),
    spacing: z.enum(SPACINGS).catch("comfortable").default("comfortable"),
    /** The title, the header's buttons and every pane of a split float on their own too. */
    header: z.boolean().default(true),
    /** Buttons for the workspaces used last, beside the title. */
    switcher: z.boolean().default(true),
    /** Paseo's New workspace shortcut, button and project rows open a dialog instead of its page. */
    dialog: z.boolean().default(false),
  }),
});
export type IslandValues = z.output<typeof islandSettings.schema>;
