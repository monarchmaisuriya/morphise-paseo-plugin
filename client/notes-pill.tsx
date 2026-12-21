// A Notes pill above each chat's message box. It opens the Markdown notes for the chat's project, its workspace and the
// chat itself, one tab each, read rendered and edited as Markdown text. The tabbed popover follows Contextualise's
// attach pill (no code copied; see the Credits list). Storage: shared/notes.ts.
import { type PluginComposerPillItemProps, type PluginComposerPillPopoverProps, useAgent, usePaseo, useSettings, useWorkspace } from "@getpaseo/plugin/client";
import { ComposerPill, Markdown, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { MAX_NOTE_LENGTH, type NoteScope, notePatch, notesLabel, openingScope, projectNotesSettings, readNote, withProjectNote } from "../shared/notes";
import { fontSize } from "../shared/design/tokens";
import { Button, Icon, PopoverBody, Segmented, type Tokens, useTokens } from "./ui/kit";

const SAVE_DELAY_MS = 1000;
const POPOVER_WIDTH = 420;
const SCOPE_TITLE: Record<NoteScope, string> = { project: "Project", workspace: "Workspace", chat: "Chat" };
const SCOPE_ICON: Record<NoteScope, string> = { project: "FolderGit2", workspace: "GitBranch", chat: "MessageSquare" };

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "failed"; message: string };
const pad = (value: number) => String(value).padStart(2, "0");
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// A workspace's note: the workspace's own metadata, read through the SDK handle (the client's workspace snapshot does
// not carry metadata). Re-read after each save and when the workspace changes.
function useWorkspaceNote(workspaceId: string): { text: string; loaded: boolean; error: string | null; reload(): void } {
  const paseo = usePaseo();
  const [state, setState] = useState<{ text: string; loaded: boolean; error: string | null }>({ text: "", loaded: false, error: null });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    const handle = paseo.workspaces.ref(workspaceId);
    handle.refresh().then(
      () => live && setState({ text: readNote(handle.metadata), loaded: true, error: null }),
      (error: unknown) => live && setState({ text: readNote(handle.metadata), loaded: true, error: message(error) }),
    );
    return () => { live = false; };
  }, [paseo, workspaceId, revision]);
  return { ...state, reload: () => setRevision((value) => value + 1) };
}

/** The three notes of one chat, and how to save each. */
function useNotes(workspaceId: string, agentId: string) {
  const paseo = usePaseo();
  const chat = useAgent(agentId, (agent) => readNote(agent.metadata)) ?? "";
  const workspace = useWorkspaceNote(workspaceId);
  const project = useWorkspace(workspaceId, (snapshot) => (snapshot.projectId ? { id: snapshot.projectId, name: snapshot.projectDisplayName ?? "this project" } : null));
  const projectNotes = useSettings(projectNotesSettings);
  const projectText = project && projectNotes.status === "ready" ? (projectNotes.values.notes[project.id] ?? "") : "";
  const notes: Record<NoteScope, string> = { project: projectText, workspace: workspace.text, chat };
  const save: Record<NoteScope, (text: string) => Promise<void>> = {
    chat: (text) => paseo.agents.ref(agentId).setMetadata(notePatch(text)),
    workspace: async (text) => {
      await paseo.workspaces.ref(workspaceId).setMetadata(notePatch(text));
      workspace.reload();
    },
    project: async (text) => {
      if (!project) throw new Error("This workspace has no project");
      if (projectNotes.status !== "ready") throw new Error("Project notes are still loading");
      const ok = await projectNotes.save(withProjectNote(projectNotes.values, project.id, text), projectNotes.revision);
      if (!ok) throw new Error(projectNotes.saveError ?? "Changed elsewhere: your text is kept, edit it to save again");
    },
  };
  const loaded = { chat: true, workspace: workspace.loaded, project: project === null || projectNotes.status !== "loading" };
  const unavailable: Partial<Record<NoteScope, string>> = {
    ...(project === null ? { project: "This workspace has no project, so it has no project note." } : {}),
    ...(projectNotes.status === "error" || projectNotes.status === "invalid" ? { project: `Project notes could not be read: ${projectNotes.error}` } : {}),
  };
  return { notes, save, loaded, unavailable, projectName: project?.name ?? null };
}

/** The Notes pill: its label counts the notes that have text. */
export function NotesPill({ workspaceId, agentId, openPopover }: PluginComposerPillItemProps) {
  const { notes } = useNotes(workspaceId, agentId);
  const label = notesLabel(notes);
  return <ComposerPill icon="NotebookPen" label={label} title={`${label}: this chat's project, workspace and chat notes`} onPress={() => openPopover(NotesPopover)} />;
}

function NotesPopover({ workspaceId, agentId, theme, layout }: PluginComposerPillPopoverProps) {
  const t = useTokens(theme, layout.compact);
  const { notes, save, loaded, unavailable, projectName } = useNotes(workspaceId, agentId);
  const [scope, setScope] = useState<NoteScope | null>(null);
  // Opens on the narrowest scope with a note, once all three have loaded, and stays where the user moves it.
  const ready = loaded.chat && loaded.workspace && loaded.project;
  const shown: NoteScope = scope ?? (ready ? openingScope(notes) : "chat");
  return (
    <PopoverBody t={t} width={POPOVER_WIDTH} gap={10}>
      <Segmented<NoteScope>
        t={t}
        label="Which notes"
        value={shown}
        onChange={setScope}
        options={(["project", "workspace", "chat"] as const).map((value) => ({ value, label: SCOPE_TITLE[value] + (notes[value].trim() ? " ·" : ""), icon: SCOPE_ICON[value] }))}
      />
      <NoteEditor
        key={shown}
        t={t}
        scope={shown}
        title={shown === "project" && projectName ? projectName : SCOPE_TITLE[shown]}
        text={notes[shown]}
        loaded={loaded[shown]}
        unavailable={unavailable[shown] ?? null}
        save={save[shown]}
      />
    </PopoverBody>
  );
}

// One scope's note: rendered Markdown, or a Markdown text box while editing. Saves a second after typing stops, and
// when Done is pressed or the editor closes; a failed save keeps the text and says why.
function NoteEditor({ t, scope, title, text, loaded, unavailable, save }: { t: Tokens; scope: NoteScope; title: string; text: string; loaded: boolean; unavailable: string | null; save(text: string): Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const latest = useRef({ draft, text, save });
  latest.current = { draft, text, save };
  const value = draft ?? text;

  const commit = (next: string) => {
    try {
      notePatch(next);
    } catch (error) {
      setStatus({ kind: "failed", message: message(error) });
      return;
    }
    setStatus({ kind: "saving" });
    latest.current.save(next).then(
      () => setStatus({ kind: "saved", at: new Date() }),
      (error: unknown) => setStatus({ kind: "failed", message: message(error) }),
    );
  };

  // Once the stored note matches the draft, show the stored one, so later edits from other apps come through.
  useEffect(() => { if (draft !== null && draft === text) setDraft(null); }, [text]);
  useEffect(() => {
    if (draft === null || draft === text) return;
    const timer = setTimeout(() => commit(draft), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);
  // Closing the popover or switching tabs saves what was typed and not yet saved.
  useEffect(() => () => { const { draft: unsaved, text: stored } = latest.current; if (unsaved !== null && unsaved !== stored) commit(unsaved); }, []);

  if (unavailable) return <Text style={t.text.meta}>{unavailable}</Text>;
  if (!loaded) return <Text style={t.text.meta}>Loading the {SCOPE_TITLE[scope].toLowerCase()} note…</Text>;

  const statusText =
    status.kind === "saving" ? "Saving…" : status.kind === "saved" ? `Saved ${pad(status.at.getHours())}:${pad(status.at.getMinutes())}` : status.kind === "failed" ? `Not saved: ${status.message}` : `Markdown · ${value.length}/${MAX_NOTE_LENGTH}`;
  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={[t.text.heading, { flex: 1 }]} numberOfLines={1}>{title}</Text>
      {editing || value.trim() ? (
        <Button t={t} size="sm" icon={editing ? "Check" : "Pencil"} label={editing ? "Done" : "Edit"} accessibilityLabel={editing ? `Done editing the ${SCOPE_TITLE[scope].toLowerCase()} note` : `Edit the ${SCOPE_TITLE[scope].toLowerCase()} note`} onPress={() => {
          if (editing && draft !== null && draft !== text) commit(draft);
          setEditing(!editing);
        }} />
      ) : null}
    </View>
  );
  const footer = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {status.kind === "idle" ? null : <Icon name={status.kind === "saving" ? "LoaderCircle" : status.kind === "failed" ? "TriangleAlert" : "Check"} size={12} color={status.kind === "failed" ? t.c.statusDanger : t.c.foregroundMuted} />}
      <Text style={status.kind === "failed" ? t.text.danger : t.text.small}>{statusText}</Text>
    </View>
  );

  if (editing)
    return (
      <View style={{ gap: 8 }}>
        {header}
        <TextInput
          accessibilityLabel={`${SCOPE_TITLE[scope]} note, in Markdown`}
          placeholder={"# Heading\n- a list item\n`code`, **bold**, [links](https://…)"}
          placeholderTextColor={t.c.foregroundMuted}
          multiline
          autoFocus
          maxLength={MAX_NOTE_LENGTH}
          value={value}
          onChangeText={setDraft}
          style={{ minHeight: 200, padding: 10, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: fontSize.sm, lineHeight: 19, color: t.c.foreground, backgroundColor: t.c.surface1, borderColor: t.c.border, borderWidth: 1, borderRadius: t.radius.control, textAlignVertical: "top" }}
        />
        {footer}
      </View>
    );

  if (!value.trim())
    return (
      <View style={{ gap: 10 }}>
        {header}
        <Text style={t.text.meta}>No {SCOPE_TITLE[scope].toLowerCase()} note yet. Notes are Markdown, saved as you type.</Text>
        <Button t={t} icon="Plus" label="Add note" accessibilityLabel={`Add a ${SCOPE_TITLE[scope].toLowerCase()} note`} onPress={() => setEditing(true)} style={{ alignSelf: "flex-start" }} />
        {status.kind === "failed" ? footer : null}
      </View>
    );

  return (
    <View style={{ gap: 8 }}>
      {header}
      <View accessibilityLabel={`${SCOPE_TITLE[scope]} note`} style={{ padding: 10, borderRadius: t.radius.control, backgroundColor: t.c.surface1 }}>
        <Markdown>{value}</Markdown>
      </View>
      {footer}
    </View>
  );
}

