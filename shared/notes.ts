import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Markdown notes for a chat, its workspace and its project. A chat's and a workspace's note live on the chat and the
// workspace themselves (metadata, under the same key), so each goes when its owner does. Projects have no metadata in
// Paseo's API, so their notes share one host document, keyed by project id.
export const NOTE_KEY = "morphise.note";
export const MAX_NOTE_LENGTH = 10_000;

export function readNote(metadata: unknown): string {
  const value = typeof metadata === "object" && metadata !== null ? (metadata as Record<string, unknown>)[NOTE_KEY] : undefined;
  return typeof value === "string" ? value : "";
}

export function notePatch(text: string): Record<typeof NOTE_KEY, string | null> {
  if (text.length > MAX_NOTE_LENGTH) throw new Error(`A note can be at most ${MAX_NOTE_LENGTH} characters`);
  return { [NOTE_KEY]: text.trim() === "" ? null : text };
}

export const NOTE_SCOPES = ["project", "workspace", "chat"] as const;
export type NoteScope = (typeof NOTE_SCOPES)[number];

export const projectNotesSettings = defineSettings({
  id: "project-notes",
  scope: "host",
  version: 1,
  schema: z.object({ notes: z.record(z.string().min(1).max(200), z.string().max(MAX_NOTE_LENGTH)).catch({}).default({}) }),
});
export type ProjectNotes = z.output<typeof projectNotesSettings.schema>;

/** The project notes with one project's note set to `text`, or removed when it is blank. */
export function withProjectNote(values: ProjectNotes, projectId: string, text: string): ProjectNotes {
  const value = notePatch(text)[NOTE_KEY];
  const notes = { ...values.notes };
  if (value === null) delete notes[projectId];
  else notes[projectId] = value;
  return { ...values, notes };
}

/** The tab a notes popover opens on: the narrowest scope that has a note, else the chat. */
export function openingScope(notes: Record<NoteScope, string>): NoteScope {
  return (["chat", "workspace", "project"] as const).find((scope) => notes[scope].trim() !== "") ?? "chat";
}

/** The pill's label: "Notes", with how many of the three scopes have a note. */
export function notesLabel(notes: Record<NoteScope, string>): string {
  const count = NOTE_SCOPES.filter((scope) => notes[scope].trim() !== "").length;
  return count ? `Notes · ${count}` : "Notes";
}
