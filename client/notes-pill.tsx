// A Notes pill above each chat's message box. It opens a large dialog with the Markdown notes for the chat's project, its
// workspace and the chat itself, one tab each: a Markdown text box beside its live rendered preview (one or the other on a
// phone), saved every second while typing. The tabbed layout follows Contextualise's attach pill (no code copied; see the
// Credits list). Storage: shared/notes.ts.
import type { PluginTheme } from "@getpaseo/plugin";
import { type PluginComposerPillItemProps, useAgent, usePaseo, useSettings, useWorkspace } from "@getpaseo/plugin/client";
import { ComposerPill, Markdown, Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { type NativeSyntheticEvent, Platform, Pressable, ScrollView, Text, type TextInput as NativeTextInput, type TextInputKeyPressEventData, View } from "react-native";
import { MAX_NOTE_LENGTH, type NoteScope, NOTE_SCOPES, notePatch, notesLabel, openingScope, projectNotesSettings, readNote, withProjectNote } from "../shared/notes";
import { fontSize } from "../shared/design/tokens";
import { blockAt, headingLevel, type NoteBlock, noteBlocks, splitLine, taskLine, toggleTask } from "../shared/note-lines";
import { Icon, type Tokens, useTokens } from "./ui/kit";
import { applyStyleSheet } from "./web";

/** How often typing is saved: a pending change is written at most a second after it was typed. */
export const AUTOSAVE_MS = 1000;
const SCOPE_TITLE: Record<NoteScope, string> = { project: "Project", workspace: "Workspace", chat: "Chat" };
const SCOPE_ICON: Record<NoteScope, string> = { project: "FolderGit2", workspace: "GitBranch", chat: "MessageSquare" };
// Paseo's dialog card is at most 520 wide; a note reads best at about 70 characters a line, so on desktop and web this one
// card is widened: the nearest container above the notes body that Paseo caps at 520 is marked and given more room. A
// phone shows the dialog as a bottom sheet, full width already.
const BODY_ID = "morphise-notes";
const WIDE = "data-morphise-notes-wide";
// Each line of a note renders on its own, so the renderer's space around a paragraph, a heading or a list would push
// every line apart; the note's own blank lines space it instead, as they do in the Markdown text.
const WIDE_CSS = `[${WIDE}] { max-width: min(760px, 92vw) !important; }
[data-morphise-note] [data-morphise-note-line] * { margin-top: 0 !important; margin-bottom: 0 !important; }
[data-morphise-note] [data-morphise-note-done] * { text-decoration: line-through; }`;
declare const document: { querySelector(selector: string): DomNode | null } | undefined;
declare function getComputedStyle(node: DomNode): { maxWidth: string };
declare function requestAnimationFrame(callback: () => void): number;
interface DomNode { parentElement: DomNode | null; setAttribute(name: string, value: string): void; removeAttribute(name: string): void }

/** Marks the dialog card around the notes body so WIDE_CSS widens it; returns the cleanup. */
function widenCard(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const removeStyle = applyStyleSheet(WIDE_CSS);
  let card: DomNode | null = null;
  requestAnimationFrame(() => {
    for (let node = document.querySelector(`[data-testid="${BODY_ID}"]`)?.parentElement ?? null; node; node = node.parentElement) {
      if (getComputedStyle(node).maxWidth === "520px") { card = node; node.setAttribute(WIDE, ""); return; }
    }
  });
  return () => { card?.removeAttribute(WIDE); removeStyle(); };
}

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "failed"; message: string };
const pad = (value: number) => String(value).padStart(2, "0");
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// A workspace's note: the workspace's own metadata, read through the SDK handle (the client's workspace snapshot does
// not carry metadata). Re-read after each save and when the workspace changes.
function useWorkspaceNote(workspaceId: string): { text: string; loaded: boolean; reload(): void } {
  const paseo = usePaseo();
  const [state, setState] = useState({ text: "", loaded: false });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    const handle = paseo.workspaces.ref(workspaceId);
    const read = () => live && setState({ text: readNote(handle.metadata), loaded: true });
    handle.refresh().then(read, read);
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
      if (!ok) throw new Error(projectNotes.saveError ?? "Changed elsewhere: your text is kept and saves again on the next edit");
    },
  };
  const loaded: Record<NoteScope, boolean> = { chat: true, workspace: workspace.loaded, project: project === null || projectNotes.status !== "loading" };
  const unavailable: Partial<Record<NoteScope, string>> = {
    ...(project === null ? { project: "This workspace has no project, so it has no project note." } : {}),
    ...(projectNotes.status === "error" || projectNotes.status === "invalid" ? { project: `Project notes could not be read: ${projectNotes.error}` } : {}),
  };
  const subtitle: Record<NoteScope, string> = { project: project?.name ?? "No project", workspace: "This workspace", chat: "This chat" };
  return { notes, save, loaded, unavailable, subtitle };
}

/** The Notes pill: its label counts the notes that have text; pressing it opens the notes dialog. */
export function NotesPill({ workspaceId, agentId, theme, layout }: PluginComposerPillItemProps) {
  const { notes } = useNotes(workspaceId, agentId);
  const [open, setOpen] = useState(false);
  const label = notesLabel(notes);
  return (
    <>
      <ComposerPill icon="NotebookPen" label={label} title={`${label}: this chat's project, workspace and chat notes`} onPress={() => setOpen(true)} />
      {open ? <NotesDialog workspaceId={workspaceId} agentId={agentId} theme={theme} compact={layout.compact} close={() => setOpen(false)} /> : null}
    </>
  );
}

function NotesDialog({ workspaceId, agentId, theme, compact, close }: { workspaceId: string; agentId: string; theme: PluginTheme; compact: boolean; close(): void }) {
  const t = useTokens(theme, compact);
  const { notes, save, loaded, unavailable, subtitle } = useNotes(workspaceId, agentId);
  const [scope, setScope] = useState<NoteScope | null>(null);
  useEffect(widenCard, []);
  // Opens on the narrowest scope with a note, once all three have loaded, and stays where the user moves it.
  const ready = loaded.chat && loaded.workspace && loaded.project;
  const shown: NoteScope = scope ?? (ready ? openingScope(notes) : "chat");
  return (
    <Modal open title="Notes" icon={<Icon name="NotebookPen" size={16} color={t.c.foreground} />} onOpenChange={(next) => { if (!next) close(); }}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
        <View testID={BODY_ID} style={{ height: compact ? undefined : 560, minHeight: 0, flex: 1 }}>
          <ScopeTabs t={t} value={shown} notes={notes} onChange={setScope} />
          <NoteEditor key={shown} t={t} scope={shown} owner={subtitle[shown]} text={notes[shown]} loaded={loaded[shown]} unavailable={unavailable[shown] ?? null} save={save[shown]} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

// The three scopes as an underlined tab row across the top of the sheet, as Paseo's own tab bars are drawn: the icon and
// name, the chosen one in the text colour over a 2 pt accent line, and a small dot after a name that has a note.
function ScopeTabs({ t, value, notes, onChange }: { t: Tokens; value: NoteScope; notes: Record<NoteScope, string>; onChange(scope: NoteScope): void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 4, paddingHorizontal: t.inset, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
      {NOTE_SCOPES.map((scope) => {
        const on = scope === value;
        const has = notes[scope].trim() !== "";
        return (
          <Pressable
            key={scope}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={`${SCOPE_TITLE[scope]} note${has ? ", has a note" : ""}`}
            onPress={() => onChange(scope)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: t.compact ? 44 : 40, paddingHorizontal: 10, marginBottom: -1, borderBottomWidth: 2, borderBottomColor: on ? t.c.accent : "transparent", opacity: on || hovered || pressed ? 1 : 0.72 })}
          >
            <Icon name={SCOPE_ICON[scope]} size={14} color={on ? t.c.foreground : t.c.foregroundMuted} />
            <Text style={{ color: on ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.base, fontWeight: on ? "500" : "400" }}>{SCOPE_TITLE[scope]}</Text>
            {has ? <View accessibilityElementsHidden style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: on ? t.c.accent : t.c.foregroundMuted }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// One scope's note on one sheet, edited in place: every block of the note shows rendered, except the one being edited,
// which shows its Markdown text. Clicking a block edits it; Enter starts the next line (continuing a list), Backspace at
// the start of a line joins it to the line above, and the arrow keys move between lines at the first or last line of a
// block. Task boxes tick with one click. While typing, the note is saved every second; switching tabs or closing saves
// what is left. A failed save keeps the text and says why.
function NoteEditor({ t, scope, owner, text, loaded, unavailable, save }: { t: Tokens; scope: NoteScope; owner: string; text: string; loaded: boolean; unavailable: string | null; save(text: string): Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const latest = useRef({ draft, text, save, saving: false, pending: false });
  latest.current = { ...latest.current, draft, text, save };
  const value = draft ?? text;

  const flush = () => {
    const current = latest.current;
    if (current.draft === null || current.draft === current.text) return;
    if (current.saving) { current.pending = true; return; }
    const next = current.draft;
    try { notePatch(next); } catch (error) { setStatus({ kind: "failed", message: message(error) }); return; }
    current.saving = true;
    setStatus({ kind: "saving" });
    current.save(next).then(
      () => setStatus({ kind: "saved", at: new Date() }),
      (error: unknown) => setStatus({ kind: "failed", message: message(error) }),
    ).finally(() => {
      current.saving = false;
      if (current.pending) { current.pending = false; flush(); }
    });
  };

  // Autosave: every second, write the draft if it changed since the last save.
  useEffect(() => {
    const timer = setInterval(flush, AUTOSAVE_MS);
    return () => { clearInterval(timer); flush(); };
  }, []);
  // Once the stored note matches the draft, show the stored one, so later edits from other apps come through.
  useEffect(() => { if (draft !== null && draft === text) setDraft(null); }, [text]);

  if (unavailable) return <Empty t={t} icon="FolderX" title="No project" text={unavailable} />;
  if (!loaded) return <Empty t={t} icon="LoaderCircle" title="Loading" text={`Loading the ${SCOPE_TITLE[scope].toLowerCase()} note…`} />;

  const saveText =
    status.kind === "saving" ? "Saving…" : status.kind === "saved" ? `Saved ${pad(status.at.getHours())}:${pad(status.at.getMinutes())}:${pad(status.at.getSeconds())}` : status.kind === "failed" ? `Not saved: ${status.message}` : "Saved automatically";

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: t.inset, paddingTop: 12, paddingBottom: 4 }}>
        <Text numberOfLines={1} style={[t.text.meta, { flex: 1 }]}>{owner}</Text>
      </View>
      <LiveNote t={t} scope={scope} value={value} onChange={setDraft} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: t.inset, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.c.border }}>
        {status.kind === "failed" ? <Icon name="TriangleAlert" size={12} color={t.c.statusDanger} /> : status.kind === "saving" ? <Icon name="LoaderCircle" size={12} color={t.c.foregroundMuted} /> : <Icon name="Check" size={12} color={t.c.foregroundMuted} />}
        <Text {...({ role: "status" } as object)} numberOfLines={1} style={[status.kind === "failed" ? t.text.danger : t.text.small, { flex: 1 }]}>{saveText}</Text>
        <Text style={t.text.small}>Markdown · {value.length.toLocaleString()} / {MAX_NOTE_LENGTH.toLocaleString()}</Text>
      </View>
    </View>
  );
}

type KeyEvent = NativeSyntheticEvent<TextInputKeyPressEventData & { shiftKey?: boolean; isComposing?: boolean }>;
type Selection = { start: number; end: number };

// The note as rendered blocks, one of which is a Markdown text box: the block that holds the cursor. Opening a block
// places the cursor where asked (the end of its text for a click), so that line becomes the line being typed in.
function LiveNote({ t, scope, value, onChange }: { t: Tokens; scope: NoteScope; value: string; onChange(next: string): void }) {
  const lines = value === "" ? [""] : value.split("\n");
  const blocks = noteBlocks(lines);
  // The block being edited (by a line inside it), and where its cursor opens. An empty note opens ready to type.
  const [editing, setEditing] = useState<number | null>(value.trim() === "" ? 0 : null);
  const [selection, setSelection] = useState<Selection | undefined>(undefined);
  const input = useRef<NativeTextInput | null>(null);
  const editedIndex = editing === null ? -1 : blockAt(blocks, editing);
  const edited = editedIndex === -1 ? null : blocks[editedIndex]!;
  const blockText = edited ? lines.slice(edited.start, edited.end + 1).join("\n") : "";

  const setLines = (next: string[]) => onChange(next.join("\n"));
  const open = (line: number, cursor: number) => { setEditing(line); setSelection({ start: cursor, end: cursor }); };
  useEffect(() => { if (editing !== null) input.current?.focus(); }, [editing]);
  // The cursor is placed once when a block opens; after that the text box keeps its own.
  useEffect(() => {
    if (!selection) return;
    const timer = setTimeout(() => setSelection(undefined), 0);
    return () => clearTimeout(timer);
  }, [selection]);

  const replaceBlock = (text: string) => {
    if (!edited) return;
    setLines([...lines.slice(0, edited.start), ...text.split("\n"), ...lines.slice(edited.end + 1)]);
  };

  const onKeyPress = (event: KeyEvent) => {
    if (!edited || Platform.OS !== "web") return;
    const key = event.nativeEvent;
    if (key.isComposing) return;
    const node = input.current as unknown as { selectionStart?: number; selectionEnd?: number } | null;
    const at = node?.selectionStart ?? blockText.length;
    const collapsed = at === (node?.selectionEnd ?? at);
    const oneLine = edited.start === edited.end;
    const firstLineEnd = blockText.includes("\n") ? blockText.indexOf("\n") : blockText.length;
    const lastLineStart = blockText.lastIndexOf("\n") + 1;
    // Enter in a one-line block: this line ends and a new one starts below, continuing a list (Enter on an empty item
    // ends the list). Inside a code block or a table, Enter is a new line in that block; Shift+Enter always is.
    if (key.key === "Enter" && !key.shiftKey && oneLine && collapsed && edited.kind !== "fence" && edited.kind !== "table") {
      event.preventDefault();
      const [before, after] = splitLine(blockText, at);
      if (before === "" && after === "" && blockText.trim() !== "") { replaceBlock(""); open(edited.start, 0); return; }
      setLines([...lines.slice(0, edited.start), before, after, ...lines.slice(edited.end + 1)]);
      open(edited.start + 1, after.length - blockText.slice(at).trimStart().length);
      return;
    }
    // Backspace at the very start joins this line to the end of the one above.
    if (key.key === "Backspace" && collapsed && at === 0 && edited.start > 0) {
      event.preventDefault();
      const above = lines[edited.start - 1]!;
      setLines([...lines.slice(0, edited.start - 1), above + blockText, ...lines.slice(edited.end + 1)]);
      open(edited.start - 1, above.length);
      return;
    }
    // Up on the first line, Down on the last: the line above or below, at the same column where it fits.
    if (key.key === "ArrowUp" && at <= firstLineEnd && edited.start > 0) {
      event.preventDefault();
      const target = blocks[blockAt(blocks, edited.start - 1)]!;
      open(target.start, Math.min(at, lines[target.start]!.length));
      return;
    }
    if (key.key === "ArrowDown" && at >= lastLineStart && edited.end < lines.length - 1) {
      event.preventDefault();
      open(edited.end + 1, Math.min(at - lastLineStart, lines[edited.end + 1]!.length));
      return;
    }
    // Escape shows the line rendered again, without closing the dialog.
    if (key.key === "Escape") {
      event.preventDefault();
      (event as unknown as { stopPropagation?(): void }).stopPropagation?.();
      setEditing(null);
    }
  };

  return (
    <ScrollView {...({ dataSet: { morphiseNote: "" } } as object)} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: t.inset, paddingTop: 4, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {blocks.map((block, index) => {
        const source = lines.slice(block.start, block.end + 1).join("\n");
        if (index === editedIndex)
          return (
            <TextInput
              key={`edit-${block.start}`}
              ref={input}
              accessibilityLabel={`${SCOPE_TITLE[scope]} note, line ${block.start + 1}, in Markdown`}
              placeholder={lines.length === 1 ? `Write the ${SCOPE_TITLE[scope].toLowerCase()} note… Markdown shows as you type` : "Type here, or start with # for a heading, - for a list, [ ] for a task"}
              placeholderTextColor={t.c.foregroundMuted}
              multiline
              autoFocus
              maxLength={MAX_NOTE_LENGTH - (value.length - source.length)}
              value={source}
              selection={selection}
              onChangeText={replaceBlock}
              onKeyPress={onKeyPress}
              onBlur={() => setEditing((current) => (current === editing ? null : current))}
              numberOfLines={block.end - block.start + 1}
              style={{ minHeight: LINE, paddingHorizontal: PAD_X, paddingVertical: 3, borderRadius: t.radius.control, backgroundColor: t.c.surface1, ...(block.kind === "fence" || block.kind === "table" ? { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: fontSize.sm } : { fontSize: fontSize.content }), lineHeight: 20, color: t.c.foreground, outlineStyle: "none" } as object}
            />
          );
        return <RenderedBlock key={`view-${block.start}`} t={t} block={block} source={source} onEdit={(cursor) => open(block.start, cursor)} onToggle={() => { const next = [...lines]; next[block.start] = toggleTask(lines[block.start]!); setLines(next); }} />;
      })}
      {editing === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a line to the ${SCOPE_TITLE[scope].toLowerCase()} note`}
          onPress={() => {
            if (lines[lines.length - 1]!.trim() === "") open(lines.length - 1, 0);
            else { setLines([...lines, ""]); open(lines.length, 0); }
          }}
          style={{ minHeight: 120 }}
        />
      ) : null}
    </ScrollView>
  );
}

// A rendered line is a button (so it can be clicked to edit), and a browser centres a button's text; a note reads from the left.
const LEFT = { textAlign: "left", alignItems: "stretch" } as object;
// A line's height and side inset, shared by a rendered line and the line being edited, so nothing moves when it opens.
const LINE = 26;
const PAD_X = 6;

// One block, rendered. A blank line keeps its height; a task gets a real checkbox that ticks with one click; everything
// else goes through Paseo's Markdown renderer, so it reads as replies do. Clicking a block edits it, cursor at its end.
function RenderedBlock({ t, block, source, onEdit, onToggle }: { t: Tokens; block: NoteBlock; source: string; onEdit(cursor: number): void; onToggle(): void }) {
  const task = block.kind === "line" ? taskLine(source) : null;
  const edit = () => onEdit(source.length);
  if (block.kind === "blank") return <Pressable accessibilityRole="button" accessibilityLabel="Edit: empty line" onPress={edit} style={{ height: 12 }} />;
  if (task)
    return (
      <View style={{ minHeight: LINE, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: PAD_X + task.indent.length * 8, paddingRight: PAD_X, paddingVertical: 2 }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.done }}
          aria-checked={task.done}
          accessibilityLabel={task.text || "Task"}
          onPress={onToggle}
          hitSlop={6}
          style={{ width: 16, height: 16, alignItems: "center", justifyContent: "center", borderRadius: 4, borderWidth: 1.5, borderColor: task.done ? t.c.accent : t.c.foregroundMuted, backgroundColor: task.done ? t.c.accent : "transparent" }}
        >
          {task.done ? <Icon name="Check" size={11} color={t.c.surface0} /> : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Edit: ${source.trim()}`} onPress={edit} {...({ dataSet: task.done ? { morphiseNoteLine: "", morphiseNoteDone: "" } : { morphiseNoteLine: "" } } as object)} style={{ flex: 1, minHeight: 20, justifyContent: "center", opacity: task.done ? 0.55 : 1, ...LEFT }}>
          <Markdown>{task.text || " "}</Markdown>
        </Pressable>
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit: ${source.trim().split("\n")[0]}`}
      onPress={edit}
      {...({ dataSet: { morphiseNoteLine: "" } } as object)}
      style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({ minHeight: LINE, justifyContent: "center", paddingHorizontal: PAD_X, paddingTop: headingLevel(source) ? 6 : 2, paddingBottom: 2, borderRadius: t.radius.control, backgroundColor: hovered ? t.c.surface1 : "transparent", ...LEFT })}
    >
      <Markdown>{source}</Markdown>
    </Pressable>
  );
}

function Empty({ t, icon, title, text }: { t: Tokens; icon: string; title: string; text: string }) {
  return (
    <View style={{ flex: 1, minHeight: 200, alignItems: "center", justifyContent: "center", gap: 8, padding: 24 }}>
      <Icon name={icon} size={22} color={t.c.foregroundMuted} />
      <Text style={t.text.heading}>{title}</Text>
      <Text style={[t.text.meta, { textAlign: "center", maxWidth: 320 }]}>{text}</Text>
    </View>
  );
}
