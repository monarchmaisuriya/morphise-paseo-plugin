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
import { blockAt, headingLevel, type NoteBlock, noteBlocks, splitLine, splitTyped, taskLine, toggleTask } from "../shared/note-lines";
import { Dropdown, Icon, MenuItem, PopoverHost, type Tokens, useTokens } from "./ui/kit";
import { applyStyleSheet } from "./web";
import { useNoteDraft } from "./note-draft";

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
[data-morphise-note] [data-morphise-note-done] * { text-decoration: line-through; }
[data-morphise-note] textarea { caret-color: var(--colors-accent, currentColor); animation: morphise-note-in 120ms ease-out; }
@keyframes morphise-note-in { from { opacity: 0.6; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { [data-morphise-note] textarea { animation: none; } }`;
declare const document: { querySelector(selector: string): DomNode | null } | undefined;
declare function getComputedStyle(node: DomNode): { maxWidth: string };
declare function requestAnimationFrame(callback: () => void): number;
declare const window: { addEventListener(type: "resize", listener: () => void): void; removeEventListener(type: "resize", listener: () => void): void } | undefined;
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

const pad = (value: number) => String(value).padStart(2, "0");

// A workspace's note: the workspace's own metadata, read once through the SDK handle (the client's workspace snapshot
// does not carry metadata). The editor seeds from it and never reads it again while open, so a save cannot be undone by
// an older read arriving late.
function useWorkspaceNote(workspaceId: string): { text: string; loaded: boolean } {
  const paseo = usePaseo();
  const [state, setState] = useState({ text: "", loaded: false });
  useEffect(() => {
    let live = true;
    const handle = paseo.workspaces.ref(workspaceId);
    const read = () => live && setState({ text: readNote(handle.metadata), loaded: true });
    handle.refresh().then(read, read);
    return () => { live = false; };
  }, [paseo, workspaceId]);
  return state;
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
    // Writes only: the editor's own text is the truth while it is open, so a save never reads the note back.
    workspace: (text) => paseo.workspaces.ref(workspaceId).setMetadata(notePatch(text)),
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
  // The header shows only the scope picker, in Paseo's leading slot; its label ("Notes for: ...") names the dialog.
  const picker = useScopePicker(t, shown, notes, subtitle, setScope);
  return (
    <Modal open title="" icon={picker.trigger} onOpenChange={(next) => { if (!next) close(); }}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
        <PopoverHost>
          <View testID={BODY_ID} style={{ height: compact ? undefined : 560, minHeight: 0, flex: 1 }}>
            <NoteEditor key={shown} t={t} scope={shown} text={notes[shown]} loaded={loaded[shown]} unavailable={unavailable[shown] ?? null} save={save[shown]} />
          </View>
          {picker.menu}
        </PopoverHost>
      </Modal.Content>
    </Modal>
  );
}

// The scope picker: a button showing the scope's icon, name and what it belongs to, opening a menu of the three scopes,
// each with what it belongs to and a dot when it has a note. The button renders in Paseo's header; the menu renders in
// the dialog body's popover layer, anchored to the button.
function useScopePicker(t: Tokens, value: NoteScope, notes: Record<NoteScope, string>, subtitle: Record<NoteScope, string>, onChange: (scope: NoteScope) => void) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<View | null>(null);
  const trigger = (
    <Pressable
      ref={anchor}
      accessibilityRole="button"
      accessibilityLabel={`Notes for: ${SCOPE_TITLE[value]}, ${subtitle[value]}. Change`}
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen(!open)}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: t.compact ? 36 : 28, paddingHorizontal: 8, borderRadius: t.radius.control, backgroundColor: open || hovered || pressed ? t.c.surface2 : t.c.surface1 })}
    >
      <Icon name={SCOPE_ICON[value]} size={13} color={t.c.foregroundMuted} />
      <Text numberOfLines={1} style={{ color: t.c.foreground, fontSize: fontSize.sm, maxWidth: 240 }}>{SCOPE_TITLE[value]}{t.compact ? "" : ` · ${subtitle[value]}`}</Text>
      <Icon name={open ? "ChevronUp" : "ChevronDown"} size={13} color={t.c.foregroundMuted} />
    </Pressable>
  );
  const menu = (
    <Dropdown t={t} open={open} onClose={() => setOpen(false)} anchor={anchor} width={320}>
      {NOTE_SCOPES.map((scope) => (
        <MenuItem
          key={scope}
          t={t}
          role="radio"
          icon={SCOPE_ICON[scope]}
          label={`${SCOPE_TITLE[scope]} · ${subtitle[scope]}`}
          hint={notes[scope].trim() ? "Has a note" : "Empty"}
          spokenLabel={`${SCOPE_TITLE[scope]} note`}
          checked={scope === value}
          onPress={() => { onChange(scope); setOpen(false); }}
        />
      ))}
    </Dropdown>
  );
  return { trigger, menu };
}

// One scope's note on one sheet, edited in place: every block of the note shows rendered, except the one being edited,
// // which shows its Markdown text, with no box or highlight around it, so the note reads as one page. Clicking a block
// edits it; Enter starts the next line (continuing a list), Backspace at the start of a line joins it to the line above,
// and the arrow keys move between lines at the first or last line of a block. Task boxes tick with one click. Saving is
// useNoteDraft's: after each pause in typing, and on switching tabs or closing.
function NoteEditor({ t, scope, text, loaded, unavailable, save }: { t: Tokens; scope: NoteScope; text: string; loaded: boolean; unavailable: string | null; save(text: string): Promise<void> }) {
  const draft = useNoteDraft(text, loaded && !unavailable, save, (next) => void notePatch(next));
  const value = draft.text;
  const status = draft.status;

  if (unavailable) return <Empty t={t} icon="FolderX" title="No project" text={unavailable} />;
  if (!loaded || !draft.ready) return <Empty t={t} icon="LoaderCircle" title="Loading" text={`Loading the ${SCOPE_TITLE[scope].toLowerCase()} note…`} />;

  const saveText =
    status.kind === "saving" ? "Saving…" : status.kind === "saved" ? `Saved ${pad(status.at.getHours())}:${pad(status.at.getMinutes())}:${pad(status.at.getSeconds())}` : status.kind === "failed" ? `Not saved: ${status.message}. Your text is kept; keep typing to try again.` : "Saves as you type";

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <LiveNote t={t} scope={scope} value={value} onChange={draft.change} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: t.inset, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.c.border }}>
        {status.kind === "failed" ? <Icon name="TriangleAlert" size={12} color={t.c.statusDanger} /> : status.kind === "saving" ? <Icon name="LoaderCircle" size={12} color={t.c.foregroundMuted} /> : <Icon name="Check" size={12} color={t.c.foregroundMuted} />}
        <Text {...({ role: "status" } as object)} numberOfLines={1} style={[status.kind === "failed" ? t.text.danger : t.text.small, { flex: 1 }]}>{saveText}</Text>
        <Text style={t.text.small}>Markdown · {value.length.toLocaleString()} / {MAX_NOTE_LENGTH.toLocaleString()}</Text>
      </View>
    </View>
  );
}

type KeyEvent = NativeSyntheticEvent<TextInputKeyPressEventData & { shiftKey?: boolean; isComposing?: boolean }>;

// The note as rendered blocks, one of which is a Markdown text box: the block that holds the cursor. Opening a block
// places the cursor where asked (the end of its text for a click), so that line becomes the line being typed in.
function LiveNote({ t, scope, value, onChange }: { t: Tokens; scope: NoteScope; value: string; onChange(update: (latest: string) => string): void }) {
  const lines = value === "" ? [""] : value.split("\n");
  const blocks = noteBlocks(lines);
  // The block being edited (by a line inside it), and where its cursor opens. An empty note opens ready to type.
  const [editing, setEditing] = useState<number | null>(value.trim() === "" ? 0 : null);
  const input = useRef<NativeTextInput | null>(null);
  const editedIndex = editing === null ? -1 : blockAt(blocks, editing);
  const edited = editedIndex === -1 ? null : blocks[editedIndex]!;
  const blockText = edited ? lines.slice(edited.start, edited.end + 1).join("\n") : "";

  // Every edit is applied to the newest note, not to the copy this render holds, so two keystrokes that arrive before the
  // next render are both kept. An edit names the lines it replaces by where they start and how many there are.
  const edit = (start: number, count: number, replacement: readonly string[]) =>
    onChange((latest) => {
      const current = latest === "" ? [""] : latest.split("\n");
      return [...current.slice(0, start), ...replacement, ...current.slice(start + count)].join("\n");
    });
  // The line being edited is an uncontrolled text box: it holds its own text while you type and reports each change, and
  // is never written back from a render (a controlled box resets its text to the last render, and drops a key typed
  // before the next one). Opening a line, or a line the editor itself changes (Enter, Backspace, arrows), gives the box
  // a new key, so it starts fresh from the note with its cursor placed where asked.
  const [opened, setOpened] = useState(0);
  const cursor = useRef(0);
  // Where the cursor is, as the text box last reported it: a phone's text box has no selectionStart to read.
  const selected = useRef({ start: 0, end: 0 });
  const open = (line: number, at: number) => { cursor.current = at; setEditing(line); setOpened((value) => value + 1); };
  useEffect(() => {
    if (editing === null) return;
    const node = input.current as unknown as { focus(): void; setSelectionRange?(start: number, end: number): void; setSelection?(start: number, end: number): void } | null;
    node?.focus();
    selected.current = { start: cursor.current, end: cursor.current };
    // A browser's text area has setSelectionRange; a phone's text box has setSelection.
    if (node?.setSelectionRange) node.setSelectionRange(cursor.current, cursor.current);
    else node?.setSelection?.(cursor.current, cursor.current);
  }, [opened]);

  // The edited line grows with its text. On a phone a multiline text box that does not scroll sizes itself to its text.
  // On the web a text area does not, so its height is read from the element after each change: shrunk to one line
  // first, so it also gets smaller when text is deleted. The height lives on the element only (never in state), so
  // fitting it never renders again and cannot loop.
  const fit = () => {
    if (Platform.OS !== "web") return;
    const node = input.current as unknown as { style: { height: string }; scrollHeight: number } | null;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.max(LINE, node.scrollHeight)}px`;
  };
  useEffect(fit, [blockText, opened]);
  // A wider or narrower dialog rewraps the line.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const replaceBlock = (text: string) => {
    if (!edited) return;
    edit(edited.start, edited.end - edited.start + 1, text.split("\n"));
  };
  // A phone keyboard's Return key cannot be stopped, so it types a newline: in a one-line block that newline ends the
  // line there and opens the next one, as Enter does on a computer (a newline the web's Enter handler let through, such
  // as one in a paste, splits the same way). Code blocks and tables keep their newlines.
  const changed = (next: string) => {
    if (!edited) return;
    const split = edited.start === edited.end && edited.kind !== "fence" && edited.kind !== "table" ? splitTyped(next) : null;
    if (!split) { replaceBlock(next); fit(); return; }
    const [before, after] = split;
    if (before === "" && after === "" && blockText.trim() !== "") { replaceBlock(""); open(edited.start, 0); return; }
    edit(edited.start, 1, [before, after]);
    open(edited.start + 1, after.length - next.slice(next.indexOf("\n") + 1).trimStart().length);
  };

  const onKeyPress = (event: KeyEvent) => {
    if (!edited) return;
    const key = event.nativeEvent;
    if (key.isComposing) return;
    const node = input.current as unknown as { selectionStart?: number; selectionEnd?: number } | null;
    const at = node?.selectionStart ?? selected.current.start;
    const collapsed = at === (node?.selectionEnd ?? selected.current.end);
    // On a phone only Backspace at the line's start is handled here (it deletes nothing, so there is nothing to stop);
    // Return arrives as a typed newline (`changed`), and there are no arrow or Escape keys.
    if (Platform.OS !== "web" && key.key !== "Backspace") return;
    const oneLine = edited.start === edited.end;
    const firstLineEnd = blockText.includes("\n") ? blockText.indexOf("\n") : blockText.length;
    const lastLineStart = blockText.lastIndexOf("\n") + 1;
    // Enter in a one-line block: this line ends and a new one starts below, continuing a list (Enter on an empty item
    // ends the list). Inside a code block or a table, Enter is a new line in that block; Shift+Enter always is.
    if (key.key === "Enter" && !key.shiftKey && oneLine && collapsed && edited.kind !== "fence" && edited.kind !== "table") {
      event.preventDefault();
      const [before, after] = splitLine(blockText, at);
      if (before === "" && after === "" && blockText.trim() !== "") { replaceBlock(""); open(edited.start, 0); return; }
      edit(edited.start, edited.end - edited.start + 1, [before, after]);
      open(edited.start + 1, after.length - blockText.slice(at).trimStart().length);
      return;
    }
    // Backspace at the very start joins this line to the end of the one above.
    if (key.key === "Backspace" && collapsed && at === 0 && edited.start > 0) {
      event.preventDefault();
      const above = lines[edited.start - 1]!;
      edit(edited.start - 1, edited.end - edited.start + 2, [above + blockText]);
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
              key={`edit-${block.start}-${opened}`}
              ref={input}
              accessibilityLabel={`${SCOPE_TITLE[scope]} note, line ${block.start + 1}, in Markdown`}
              placeholder={lines.length === 1 ? `Write the ${SCOPE_TITLE[scope].toLowerCase()} note… Markdown shows as you type` : "Type here, or start with # for a heading, - for a list, [ ] for a task"}
              placeholderTextColor={t.c.foregroundMuted}
              multiline
              autoFocus
              maxLength={MAX_NOTE_LENGTH - (value.length - source.length)}
              defaultValue={source}
              onChangeText={changed}
              onSelectionChange={(event) => { selected.current = event.nativeEvent.selection; }}
              onKeyPress={onKeyPress}
              onBlur={() => setEditing((current) => (current === editing ? null : current))}
              scrollEnabled={false}
              style={{ minHeight: LINE, paddingHorizontal: PAD_X, paddingTop: headingLevel(source) ? 6 : 2, paddingBottom: 2, overflow: "hidden", ...lineType(block, source, t), color: t.c.foreground, outlineStyle: "none" } as object}
            />
          );
        return <RenderedBlock key={`view-${block.start}`} t={t} block={block} source={source} onEdit={(cursor) => open(block.start, cursor)} onToggle={() => edit(block.start, 1, [toggleTask(lines[block.start]!)])} />;
      })}
      {editing === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a line to the ${SCOPE_TITLE[scope].toLowerCase()} note`}
          onPress={() => {
            if (lines[lines.length - 1]!.trim() === "") open(lines.length - 1, 0);
            else { edit(lines.length, 0, [""]); open(lines.length, 0); }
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

// The type of the line being edited matches the line as Paseo renders it (components/markdown/styles.ts: text at the
// content size, as moved by Settings > Appearance, on every layout, with a 1.4 line height, headings 1.6, 1.4, 1.2 and 1.1 times it, bold, at 1.3), so a line keeps its size
// and place when it turns from rendered to editable and back, and the note does not jump. Code and tables keep the
// monospace face they are written in.
const HEADING_SCALE = [1, 1.6, 1.4, 1.2, 1.1, 1, 1];
function lineType(block: NoteBlock, source: string, t: Tokens): object {
  const size = t.size("content");
  if (block.kind === "fence" || block.kind === "table") return { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: t.size("code"), lineHeight: 20 };
  const level = headingLevel(source);
  // Paseo's web font stack (styles/theme.ts DEFAULT_UI_FONT_STACK); a text box would otherwise use the browser's own.
  const face = Platform.OS === "web" ? { fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" } : null;
  if (!level) return { ...face, fontSize: size, lineHeight: Math.round(size * 1.4) };
  const scaled = Math.round(size * HEADING_SCALE[level]!);
  return { ...face, fontSize: scaled, lineHeight: Math.round(size * HEADING_SCALE[level]! * 1.3), fontWeight: "700" };
}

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
        <Pressable accessibilityRole="button" accessibilityLabel={`Edit: ${source.trim()}`} onPress={edit} {...({ dataSet: task.done ? { morphiseNoteLine: "", morphiseNoteDone: "" } : { morphiseNoteLine: "" } } as object)} style={{ flex: 1, minHeight: 20, justifyContent: "center", opacity: task.done ? 0.55 : 1, cursor: "text", ...LEFT } as object}>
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
      style={{ minHeight: LINE, justifyContent: "center", paddingHorizontal: PAD_X, paddingTop: headingLevel(source) ? 6 : 2, paddingBottom: 2, cursor: "text", ...LEFT } as object}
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
