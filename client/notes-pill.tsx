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
// Paseo's dialog card is at most 520 wide; notes want room for a text box and its preview, so on desktop and web this one
// card is widened: the nearest container above the notes body that Paseo caps at 520 is marked and given more room. A
// phone shows the dialog as a bottom sheet, full width already.
const BODY_ID = "morphise-notes";
const WIDE = "data-morphise-notes-wide";
const WIDE_CSS = `[${WIDE}] { max-width: min(1080px, 92vw) !important; }`;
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
        <View testID={BODY_ID} style={{ height: compact ? undefined : 600, minHeight: 0, flex: 1, padding: compact ? 16 : 24, gap: 16 }}>
          <ScopeTabs t={t} value={shown} notes={notes} subtitle={subtitle} onChange={setScope} />
          <NoteEditor key={shown} t={t} scope={shown} text={notes[shown]} loaded={loaded[shown]} unavailable={unavailable[shown] ?? null} save={save[shown]} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

// The three scopes as one row of tabs, drawn like Morphise's other dialog tabs (Add project): each with its icon, its name,
// what it belongs to, and a dot when it has a note.
function ScopeTabs({ t, value, notes, subtitle, onChange }: { t: Tokens; value: NoteScope; notes: Record<NoteScope, string>; subtitle: Record<NoteScope, string>; onChange(scope: NoteScope): void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: 3, gap: 3, borderRadius: t.radius.panel, backgroundColor: t.c.surface1 }}>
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
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flex: 1, minWidth: 0, minHeight: t.compact ? 48 : 42, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: t.radius.row, backgroundColor: on ? t.c.surface2 : hovered || pressed ? t.c.surface2 + "80" : "transparent" })}
          >
            <Icon name={SCOPE_ICON[scope]} size={15} color={on ? t.c.foreground : t.c.foregroundMuted} />
            <View style={{ minWidth: 0, flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ color: on ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.base, fontWeight: on ? "500" : "400" }}>{SCOPE_TITLE[scope]}</Text>
              {t.compact ? null : <Text numberOfLines={1} style={[t.text.small, { opacity: 0.8 }]}>{subtitle[scope]}</Text>}
            </View>
            {has ? <View accessibilityElementsHidden style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.c.accent }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// One scope's note: a Markdown text box and its rendered preview side by side (one at a time on a phone, switched with
// Write and Preview). While typing, the change is saved every second; leaving the tab or closing the dialog saves what is
// left. A failed save keeps the text and says why.
function NoteEditor({ t, scope, text, loaded, unavailable, save }: { t: Tokens; scope: NoteScope; text: string; loaded: boolean; unavailable: string | null; save(text: string): Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [view, setView] = useState<"write" | "preview">(text.trim() ? "preview" : "write");
  const [focused, setFocused] = useState(false);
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

  if (unavailable) return <Empty t={t} icon="FolderX" text={unavailable} />;
  if (!loaded) return <Empty t={t} icon="LoaderCircle" text={`Loading the ${SCOPE_TITLE[scope].toLowerCase()} note…`} />;

  const statusText =
    status.kind === "saving" ? "Saving…" : status.kind === "saved" ? `Saved ${pad(status.at.getHours())}:${pad(status.at.getMinutes())}:${pad(status.at.getSeconds())}` : status.kind === "failed" ? `Not saved: ${status.message}` : "Saves every second as you type";
  const box = { flex: 1, minHeight: t.compact ? 260 : 0, borderRadius: t.radius.row, borderWidth: 1, borderColor: t.c.border, backgroundColor: t.c.surface1 } as const;
  // The text box's border takes the accent while it has focus, as Morphise's other fields do (ui/kit Field).
  const editor = (
    <TextInput
      accessibilityLabel={`${SCOPE_TITLE[scope]} note, in Markdown`}
      placeholder={"# A heading\n\n- a list item\n- [ ] a to-do\n\n`code`, **bold**, [a link](https://…)"}
      placeholderTextColor={t.c.foregroundMuted}
      multiline
      autoFocus={!text.trim()}
      maxLength={MAX_NOTE_LENGTH}
      value={value}
      onChangeText={setDraft}
      style={[box, focused ? { borderColor: t.c.accent } : null, { padding: 16, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: fontSize.sm, lineHeight: 20, color: t.c.foreground, textAlignVertical: "top", outlineStyle: "none" } as object]}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
  const preview = (
    <ScrollView accessibilityLabel={`${SCOPE_TITLE[scope]} note, rendered`} style={box} contentContainerStyle={{ padding: 16 }}>
      {value.trim() ? <Markdown>{value}</Markdown> : <Text style={t.text.meta}>Nothing to preview yet. Write Markdown and it shows here as it will read.</Text>}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, minHeight: 0, gap: 10 }}>
      {t.compact ? (
        <View style={{ flexDirection: "row", gap: 6 }}>
          {(["write", "preview"] as const).map((mode) => (
            <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: view === mode }} onPress={() => setView(mode)} style={{ height: 36, paddingHorizontal: 14, justifyContent: "center", borderRadius: t.radius.control, backgroundColor: view === mode ? t.c.surface2 : "transparent" }}>
              <Text style={{ color: view === mode ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.base }}>{mode === "write" ? "Write" : "Preview"}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Text style={[t.text.small, { flex: 1 }]}>Markdown</Text>
          <Text style={[t.text.small, { flex: 1 }]}>Preview</Text>
        </View>
      )}
      <View style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: 12 }}>
        {t.compact ? (view === "write" ? editor : preview) : <>{editor}{preview}</>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {status.kind === "idle" ? null : <Icon name={status.kind === "saving" ? "LoaderCircle" : status.kind === "failed" ? "TriangleAlert" : "Check"} size={12} color={status.kind === "failed" ? t.c.statusDanger : t.c.foregroundMuted} />}
        <Text style={[status.kind === "failed" ? t.text.danger : t.text.small, { flex: 1 }]}>{statusText}</Text>
        <Text style={t.text.small}>{value.length.toLocaleString()} / {MAX_NOTE_LENGTH.toLocaleString()}</Text>
      </View>
    </View>
  );
}

function Empty({ t, icon, text }: { t: Tokens; icon: string; text: string }) {
  return (
    <View style={{ flex: 1, minHeight: 200, alignItems: "center", justifyContent: "center", gap: 10, borderRadius: t.radius.row, borderWidth: 1, borderStyle: "dashed", borderColor: t.c.border }}>
      <Icon name={icon} size={20} color={t.c.foregroundMuted} />
      <Text style={[t.text.meta, { textAlign: "center", maxWidth: 360 }]}>{text}</Text>
    </View>
  );
}
