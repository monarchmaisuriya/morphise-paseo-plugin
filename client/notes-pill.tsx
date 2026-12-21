// A Notes pill above each chat's message box. It opens a large dialog with the Markdown notes for the chat's project, its
// workspace and the chat itself, one tab each: a Markdown text box beside its live rendered preview (one or the other on a
// phone), saved every second while typing. The tabbed layout follows Contextualise's attach pill (no code copied; see the
// Credits list). Storage: shared/notes.ts.
import type { PluginTheme } from "@getpaseo/plugin";
import { type PluginComposerPillItemProps, useAgent, usePaseo, useSettings, useWorkspace } from "@getpaseo/plugin/client";
import { ComposerPill, Markdown, Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { MAX_NOTE_LENGTH, type NoteScope, NOTE_SCOPES, notePatch, notesLabel, openingScope, projectNotesSettings, readNote, withProjectNote } from "../shared/notes";
import { fontSize } from "../shared/design/tokens";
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
const WIDE_CSS = `[${WIDE}] { max-width: min(760px, 92vw) !important; }`;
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

// One scope's note on one sheet: rendered Markdown to read, a Markdown text box to write, switched with Preview and Write
// (an empty note opens in Write). While typing, the change is saved every second; switching tabs or closing saves what is
// left. A failed save keeps the text and says why.
function NoteEditor({ t, scope, owner, text, loaded, unavailable, save }: { t: Tokens; scope: NoteScope; owner: string; text: string; loaded: boolean; unavailable: string | null; save(text: string): Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Decided once when the tab opens (a note to read opens in Preview, an empty one in Write), then only by the person:
  // the first autosave must not switch a note being written to Preview.
  const [mode, setMode] = useState<"write" | "preview">(text.trim() ? "preview" : "write");
  const latest = useRef({ draft, text, save, saving: false, pending: false });
  latest.current = { ...latest.current, draft, text, save };
  const value = draft ?? text;
  const view = mode;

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
  const empty = !value.trim();

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: t.inset, paddingTop: 12, paddingBottom: 8 }}>
        <Text numberOfLines={1} style={[t.text.meta, { flex: 1 }]}>{owner}</Text>
        <ModeSwitch t={t} value={view} onChange={setMode} />
      </View>
      <View style={{ flex: 1, minHeight: t.compact ? 280 : 0 }}>
        {view === "write" ? (
          <TextInput
            accessibilityLabel={`${SCOPE_TITLE[scope]} note, in Markdown`}
            placeholder={`Write the ${SCOPE_TITLE[scope].toLowerCase()} note in Markdown…`}
            placeholderTextColor={t.c.foregroundMuted}
            multiline
            autoFocus
            maxLength={MAX_NOTE_LENGTH}
            value={value}
            onChangeText={setDraft}
            style={{ flex: 1, paddingHorizontal: t.inset + 4, paddingVertical: 8, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: fontSize.base, lineHeight: 22, color: t.c.foreground, textAlignVertical: "top", outlineStyle: "none" } as object}
          />
        ) : empty ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Write a ${SCOPE_TITLE[scope].toLowerCase()} note`} onPress={() => setMode("write")} style={{ flex: 1 }}>
            <Empty t={t} icon={SCOPE_ICON[scope]} title={`No ${SCOPE_TITLE[scope].toLowerCase()} note yet`} text="Click to write one in Markdown. It saves as you type." />
          </Pressable>
        ) : (
          <ScrollView accessibilityLabel={`${SCOPE_TITLE[scope]} note`} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: t.inset + 4, paddingTop: 4, paddingBottom: 24 }}>
            <Markdown>{value}</Markdown>
          </ScrollView>
        )}
      </View>
      <View accessibilityRole="summary" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: t.inset, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.c.border }}>
        {status.kind === "failed" ? <Icon name="TriangleAlert" size={12} color={t.c.statusDanger} /> : status.kind === "saving" ? <Icon name="LoaderCircle" size={12} color={t.c.foregroundMuted} /> : <Icon name="Check" size={12} color={t.c.foregroundMuted} />}
        <Text {...({ role: "status" } as object)} numberOfLines={1} style={[status.kind === "failed" ? t.text.danger : t.text.small, { flex: 1 }]}>{saveText}</Text>
        <Text style={t.text.small}>Markdown · {value.length.toLocaleString()} / {MAX_NOTE_LENGTH.toLocaleString()}</Text>
      </View>
    </View>
  );
}

// Write and Preview, as a small two-part switch.
function ModeSwitch({ t, value, onChange }: { t: Tokens; value: "write" | "preview"; onChange(mode: "write" | "preview"): void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: 2, gap: 2, borderRadius: t.radius.control + 2, backgroundColor: t.c.surface1 }}>
      {(["preview", "write"] as const).map((mode) => {
        const on = value === mode;
        return (
          <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={mode === "write" ? "Write" : "Preview"} onPress={() => onChange(mode)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: t.compact ? 32 : 26, paddingHorizontal: 9, borderRadius: t.radius.control, backgroundColor: on ? t.c.surface2 : hovered || pressed ? t.c.surface2 + "66" : "transparent" })}>
            <Icon name={mode === "write" ? "Pencil" : "Eye"} size={12} color={on ? t.c.foreground : t.c.foregroundMuted} />
            <Text style={{ color: on ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.sm, fontWeight: on ? "500" : "400" }}>{mode === "write" ? "Write" : "Preview"}</Text>
          </Pressable>
        );
      })}
    </View>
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
