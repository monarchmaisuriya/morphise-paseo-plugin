import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Morphise's Add project dialog: Paseo's Existing, Clone and New folder tabs, plus Independent. The plugin API has no way to
// add a tab to Paseo's own dialog, so Morphise opens this one from the sidebar's Add project button while the switch is on.
// The daemon side runs Paseo's CLI (server/add-project.ts).

export const addProjectSettings = defineSettings({ id: "add-project", scope: "device", version: 1, schema: z.object({
  // Morphise's dialog opens from Add project (button and shortcut) instead of Paseo's.
  replaceDialog: z.boolean().default(true),
  // The tab the dialog opens on.
  defaultTab: z.enum(["independent", "existing", "clone", "new-folder"]).default("independent"),
  // Where Clone and New folder put a new folder; empty means the folder last used, else the home folder.
  location: z.string().max(1000).default(""),
}) });

const opened = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), projectId: z.string(), path: z.string() }), z.object({ ok: z.literal(false), error: z.string() })]);
export type OpenedProject = z.output<typeof opened>;

// `added`: already a Paseo project (opening it again just selects it); `repo`: a Git repository.
const folder = z.object({ path: z.string(), name: z.string(), added: z.boolean().default(false), repo: z.boolean().default(false) });
export type FolderSuggestion = z.output<typeof folder>;

/** Folders to offer in Existing: Paseo's projects first, then Git repositories near the folders they live in, filtered by `query`. */
export const suggestFolders = defineRpc({ name: "morphise.add-project.suggest", input: z.object({ query: z.string().max(1000) }), output: z.object({ home: z.string(), folders: z.array(folder) }) });
export const openFolderProject = defineRpc({ name: "morphise.add-project.open", input: z.object({ path: z.string().min(1).max(1000) }), output: opened });
export const cloneProject = defineRpc({ name: "morphise.add-project.clone", input: z.object({ repo: z.string().min(1).max(2000), location: z.string().max(1000) }), output: opened });
export const createFolderProject = defineRpc({ name: "morphise.add-project.new-folder", input: z.object({ name: z.string().min(1).max(200), location: z.string().max(1000) }), output: opened });

/** A folder name Paseo's New folder accepts: no path separators, not "." or "..", no leading dash. */
export function checkFolderName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a folder name";
  if (trimmed === "." || trimmed === ".." || /[/\\]/.test(trimmed) || trimmed.startsWith("-")) return "Use a plain folder name";
  return null;
}

/** "owner/repo", or a Git URL Morphise accepts elsewhere. */
export function isRepoReference(value: string): boolean {
  const text = value.trim();
  if (!text || text.startsWith("-") || /\s/.test(text)) return false;
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(text) || /^(https|ssh|file):\/\/\S+$/i.test(text) || /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:\S+$/.test(text);
}

/** The folder a clone lands in: the repository's last part without ".git", as Paseo's clone names it. */
export function cloneFolderName(repo: string): string | null {
  const text = repo.trim().replace(/\/+$/, "");
  if (!isRepoReference(text)) return null;
  return text.split(/[/:]/).pop()!.replace(/\.git$/i, "") || null;
}

/** "~/a/b" style: the location as typed, or the home folder when empty, joined with a child name. */
export function joinLocation(location: string, name: string): string {
  const base = location.trim() || "~";
  return `${base.replace(/\/+$/, "")}/${name}`;
}
