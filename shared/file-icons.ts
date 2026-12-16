import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// File and folder icons for Paseo's Files panel and its file tabs: the full Material Icon Theme (material-icon-theme, MIT), which names an icon
// for about 1,200 file types and 4,500 folder names. Paseo ships 53 of its file icons and one grey folder. The daemon holds the package and
// answers with the icon for a name; the client draws it over Paseo's own.

export const ICON_NAME = z.string().min(1).max(255);

const iconEntry = z.object({ name: ICON_NAME, kind: z.enum(["file", "folder", "folder-open"]) });
export type IconEntry = z.infer<typeof iconEntry>;

export const readFileIcons = defineRpc({
  name: "files.icons.read",
  input: z.object({ entries: z.array(iconEntry).max(400) }),
  // One SVG per distinct icon, and for each entry the index of its icon (null when the theme has none, so Paseo's own stays).
  output: z.object({ svgs: z.array(z.string().max(60_000)), icons: z.array(z.number().int().nullable()) }),
});
