import { useEffect, useMemo, useRef, useState } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import { useProjects, useRpc, useSettings, type ProjectRef } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { Pressable, ScrollView, Text, View } from "react-native";
import { addProjectSettings, checkFolderName, cloneFolderName, cloneProject, createFolderProject, type FolderSuggestion, isRepoReference, joinLocation, type OpenedProject, openFolderProject, suggestFolders } from "../shared/add-project";
import { addIndependentMember, checkMemberName, createIndependentProject, isCloneUrl, memberNameFrom } from "../shared/independent-projects";
import { fontSize } from "../shared/design/tokens";
import { Button, Field, Icon, type Tokens, tokens } from "./ui/kit";
import { desktopApp, isMac } from "./web";
import { ServiceIcon } from "./task-icons";

// Morphise's Add project dialog. Paseo's own (packages/app add-project-flow) has Existing, Clone and New folder; the plugin API
// cannot add a tab to it, so this one draws the same three, in the same order, layout and words, and adds Independent: a project
// made of several Git repositories whose workspaces are always worktrees (server/independent-projects.ts). It opens from Paseo's
// Add project button and shortcut while Settings, General, Add project says so (client/add-project-takeover.ts).

export type AddProjectTab = "existing" | "clone" | "new-folder" | "independent";
const TABS: readonly { value: AddProjectTab; label: string; icon: string; key: string }[] = [
  { value: "independent", label: "Independent", icon: "Boxes", key: "1" },
  { value: "existing", label: "Existing", icon: "Folder", key: "2" },
  { value: "clone", label: "Clone", icon: "Github", key: "3" },
  { value: "new-folder", label: "New folder", icon: "FolderPlus", key: "4" },
];

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));
const tilde = (path: string, home: string) => (home && (path === home || path.startsWith(`${home}/`)) ? `~${path.slice(home.length)}` : path);

/** The desktop app's folder picker (Paseo's Browse uses the same bridge); null when this client has none. */
async function pickFolder(): Promise<string | null> {
  const dialog = (globalThis as { paseoDesktop?: { dialog?: { open?(options: object): Promise<unknown> } } }).paseoDesktop?.dialog;
  if (typeof dialog?.open !== "function") return null;
  const picked = await dialog.open({ directory: true, multiple: false, createDirectory: true });
  return typeof picked === "string" ? picked : null;
}

// Paseo's segmented control: a track with the selected tab raised, icon and label, equal widths.
function Tabs({ t, value, onChange, disabled }: { t: Tokens; value: AddProjectTab; onChange(tab: AddProjectTab): void; disabled: boolean }) {
  return (
    <View accessibilityRole="tablist" testID="morphise-add-project-tabs" style={{ flexDirection: "row", padding: 3, gap: 3, borderRadius: t.radius.panel, backgroundColor: t.c.surface1 }}>
      {TABS.map((tab) => {
        const on = tab.value === value;
        return (
          <Pressable key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: on, disabled }} aria-selected={on} accessibilityLabel={tab.label} disabled={disabled} onPress={() => onChange(tab.value)}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flex: 1, minWidth: 0, height: t.compact ? 40 : 34, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: t.radius.panel - 2, backgroundColor: on ? t.c.surface2 : hovered || pressed ? t.c.surface2 : "transparent", opacity: disabled && !on ? 0.5 : 1 })}>
            {tab.value === "clone" ? <ServiceIcon service="github" size={15} color={on ? t.c.foreground : t.c.foregroundMuted} /> : <Icon name={tab.icon} size={15} color={on ? t.c.foreground : t.c.foregroundMuted} />}
            <Text numberOfLines={1} style={{ color: on ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.base, fontWeight: on ? "500" : "400" }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// The part of `text` that matches `needle`, drawn brighter, so a search result shows why it matched.
function Highlighted({ text, needle, style, strong }: { text: string; needle: string; style: object; strong: string }) {
  const at = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) return <Text numberOfLines={1} style={style}>{text}</Text>;
  return <Text numberOfLines={1} style={style}>{text.slice(0, at)}<Text style={{ color: strong, fontWeight: "600" }}>{text.slice(at, at + needle.length)}</Text>{text.slice(at + needle.length)}</Text>;
}

// Paseo's folder rows, tightened: a folder or repository icon, the name with the path beside it, an "Added" tag for a folder
// that is already a project (opening it again just selects it), and the Enter key on the active row.
function FolderRow({ t, folder, detail, needle, active, onPress, onHover, testID }: { t: Tokens; folder: FolderSuggestion; detail: string; needle: string; active: boolean; onPress(): void; onHover(): void; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${folder.name}, ${detail}${folder.added ? ", already added" : ""}`} accessibilityState={{ selected: active }} testID={testID} onPress={onPress} onHoverIn={onHover}
      style={{ height: t.compact ? 52 : 44, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 4, paddingHorizontal: 10, borderRadius: t.radius.row, backgroundColor: active ? t.c.surface2 : "transparent" }}>
      <Icon name={folder.repo ? "FolderGit2" : "Folder"} size={16} color={active ? t.c.foreground : t.c.foregroundMuted} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Highlighted text={folder.name} needle={needle} strong={t.c.foreground} style={{ flexShrink: 0, maxWidth: "55%", color: t.c.foreground, fontSize: fontSize.base }} />
        <Highlighted text={detail} needle={needle} strong={t.c.foreground} style={{ flex: 1, minWidth: 0, color: t.c.foregroundMuted, fontSize: fontSize.sm }} />
      </View>
      {folder.added ? <Text style={{ color: t.c.foregroundMuted, fontSize: 11, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, borderWidth: 1, borderColor: t.c.border }}>Added</Text> : null}
      {active ? <View style={{ paddingHorizontal: 5, height: 18, justifyContent: "center", borderRadius: 4, borderWidth: 1, borderColor: t.c.border }}><Icon name="CornerDownLeft" size={11} color={t.c.foregroundMuted} /></View> : null}
    </Pressable>
  );
}

function GroupLabel({ t, label, count }: { t: Tokens; label: string; count: number }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 }}>
    <Text style={{ color: t.c.foregroundMuted, fontSize: 11, fontWeight: "600", letterSpacing: 0.3, textTransform: "uppercase" }}>{label}</Text>
    <Text style={{ color: t.c.foregroundMuted, fontSize: 11, opacity: 0.7 }}>{count}</Text>
  </View>;
}

// A muted panel for the list, its empty and loading states drawn in the same place so the dialog never jumps.
function List({ t, children, empty, emptyIcon = "FolderSearch", emptyHint }: { t: Tokens; children: React.ReactNode; empty: string | null; emptyIcon?: string; emptyHint?: string }) {
  return (
    <View style={{ flex: 1, minHeight: 0, borderRadius: t.radius.panel, borderWidth: 1, borderColor: t.c.border, backgroundColor: t.c.surface1, overflow: "hidden" }}>
      {empty ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 }}>
        <Icon name={emptyIcon} size={20} color={t.c.foregroundMuted} />
        <Text style={[t.text.body, { color: t.c.foreground }]}>{empty}</Text>
        {emptyHint ? <Text style={[t.text.meta, { textAlign: "center", maxWidth: 360 }]}>{emptyHint}</Text> : null}
      </View> : <ScrollView contentContainerStyle={{ paddingBottom: 4 }}>{children}</ScrollView>}
    </View>
  );
}

// One of your projects or repositories in the Independent tab: pressing it adds it as a repository, or takes it out again.
function PickRow({ t, folder, detail, needle, picked, disabled, onPress }: { t: Tokens; folder: FolderSuggestion; detail: string; needle: string; picked: boolean; disabled: boolean; onPress(): void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: picked, disabled }} aria-checked={picked} accessibilityLabel={`${folder.name}, ${detail}`} disabled={disabled} onPress={onPress}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ height: t.compact ? 48 : 40, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 4, paddingHorizontal: 10, borderRadius: t.radius.row, backgroundColor: hovered || pressed ? t.c.surface2 : "transparent" })}>
      <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: picked ? t.c.accent : t.c.border, backgroundColor: picked ? t.c.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
        {picked ? <Icon name="Check" size={11} color={t.c.accentForeground ?? t.c.foreground} /> : null}
      </View>
      <Icon name={folder.repo ? "FolderGit2" : "Folder"} size={15} color={t.c.foregroundMuted} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Highlighted text={folder.name} needle={needle} strong={t.c.foreground} style={{ flexShrink: 0, maxWidth: "55%", color: t.c.foreground, fontSize: fontSize.base }} />
        <Highlighted text={detail} needle={needle} strong={t.c.foreground} style={{ flex: 1, minWidth: 0, color: t.c.foregroundMuted, fontSize: fontSize.sm }} />
      </View>
    </Pressable>
  );
}

// Where a new project will be, read back before it is made.
function Destination({ t, label, path }: { t: Tokens; label: string; path: string | null }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, minHeight: 36, borderRadius: t.radius.control, backgroundColor: t.c.surface1 }}>
    <Icon name="CornerDownRight" size={14} color={t.c.foregroundMuted} />
    <Text style={t.text.meta}>{label}</Text>
    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: path ? t.c.foreground : t.c.foregroundMuted, fontSize: fontSize.sm }}>{path ?? "..."}</Text>
  </View>;
}

function Hint({ t, keys, label }: { t: Tokens; keys: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ paddingHorizontal: 6, height: 20, justifyContent: "center", borderRadius: 4, borderWidth: 1, borderColor: t.c.border, backgroundColor: t.c.surface1 }}><Text style={{ color: t.c.foregroundMuted, fontSize: 11 }}>{keys}</Text></View>
      <Text style={t.text.meta}>{label}</Text>
    </View>
  );
}

// One repository in the Independent tab: a URL or a path on this host, and the folder name it gets in every task.
type Draft = { source: string; name: string };
const draftName = (draft: Draft) => draft.name.trim() || (draft.source.trim() ? memberNameFrom(draft.source) : "");

export function AddProjectDialog({ theme, compact, initialTab, onClose, openProject }: { theme: PluginTheme; compact: boolean; initialTab?: AddProjectTab; onClose(): void; openProject(ref: ProjectRef): void }) {
  const t = useMemo(() => tokens(theme, compact), [theme, compact]);
  const settings = useSettings(addProjectSettings);
  const values = settings.status === "ready" ? settings.values : addProjectSettings.schema.parse({});
  const [tab, setTab] = useState<AddProjectTab>(initialTab ?? values.defaultTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState(values.location);
  const [folderName, setFolderName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([{ source: "", name: "" }]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState<string | null>(null);
  // The Independent tab's own filter over your projects and repositories.
  const [pickQuery, setPickQuery] = useState("");
  const [suggestions, setSuggestions] = useState<{ home: string; folders: FolderSuggestion[] } | null>(null);
  const suggest = useRpc(suggestFolders), open = useRpc(openFolderProject), clone = useRpc(cloneProject), newFolder = useRpc(createFolderProject);
  const createIndependent = useRpc(createIndependentProject), addMember = useRpc(addIndependentMember);
  const projects = useProjects();
  // A registered project opens once the sidebar knows it; the project list arrives a moment after the CLI returns.
  const waiting = useRef<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const browse = desktopApp();

  useEffect(() => { setError(null); setActive(0); }, [tab]);
  useEffect(() => {
    if (tab !== "existing" && tab !== "independent") return;
    let live = true;
    const timer = setTimeout(() => void suggest({ query: tab === "existing" ? query : pickQuery }).then((result) => { if (live) { setSuggestions(result); setActive(0); } }, (reason: unknown) => { if (live) setError(describe(reason)); }), 120);
    return () => { live = false; clearTimeout(timer); };
  }, [tab, query, pickQuery]);
  useEffect(() => {
    if (!pending) return;
    const found = projects.find((ref) => ref.id === pending);
    if (found) { waiting.current = null; setPending(null); onClose(); openProject(found); }
  }, [projects, pending]);
  useEffect(() => {
    if (!pending) return;
    // The project is registered either way; if the list is slow, close rather than wait forever.
    const timer = setTimeout(() => { if (waiting.current === pending) onClose(); }, 5000);
    return () => clearTimeout(timer);
  }, [pending]);

  const finish = (result: OpenedProject) => {
    if (!result.ok) { setError(result.error); setBusy(false); setProgress(null); return; }
    setProgress("Opening project");
    waiting.current = result.projectId;
    setPending(result.projectId);
  };
  const run = async (action: () => Promise<OpenedProject>, doing: string) => {
    setBusy(true); setError(null); setProgress(doing);
    try { finish(await action()); } catch (reason) { setError(describe(reason)); setBusy(false); setProgress(null); }
  };

  const createIndependentProjectNow = async () => {
    setBusy(true); setError(null); setProgress("Creating project");
    let id: string | null = null;
    try {
      const created = await createIndependent({ name: projectName });
      if (!created.ok) { setError(created.error); setBusy(false); return; }
      id = created.project.id;
      for (const [index, draft] of drafts.filter((item) => item.source.trim()).entries()) {
        setProgress(`Adding ${draftName(draft)} (${index + 1} of ${filled.length})`);
        const added = await addMember({ id, source: draft.source.trim(), name: draftName(draft) });
        if (!added.ok) throw new Error(`${draft.source.trim()}: ${added.error}`);
      }
      const projectId = created.project.projectId;
      if (!projectId) throw new Error("Paseo did not list the new project");
      finish({ ok: true, projectId, path: created.project.anchor });
    } catch (reason) {
      // The project exists; its added repositories stay, and the error says which one failed so it can be fixed in settings.
      setError(`${describe(reason)}${id ? ". The project was created; add the rest from Settings, General, Add project." : ""}`);
      setBusy(false); setProgress(null);
    }
  };

  const rows = tab === "existing" ? [...(suggestions?.folders ?? []).filter((row) => row.added), ...(suggestions?.folders ?? []).filter((row) => !row.added)] : [];
  const addedCount = rows.filter((row) => row.added).length;
  const filled = drafts.filter((item) => item.source.trim());
  const draftProblem = (draft: Draft, index: number): string | null => {
    if (!draft.source.trim()) return null;
    if (!isCloneUrl(draft.source) && !/^[/~]/.test(draft.source.trim())) return "Use a Git URL or a full path";
    const problem = checkMemberName(draftName(draft));
    if (problem) return problem;
    return drafts.some((other, at) => at < index && other.source.trim() && draftName(other) === draftName(draft)) ? `${draftName(draft)} is used twice` : null;
  };
  const draftsOk = filled.length > 0 && drafts.every((draft, index) => !draftProblem(draft, index));
  // Your projects and repositories, offered as members: projects first, the ones already picked marked.
  const home = suggestions?.home ?? "";
  const picks = tab === "independent" ? [...(suggestions?.folders ?? []).filter((row) => row.added), ...(suggestions?.folders ?? []).filter((row) => !row.added)] : [];
  const pickedIndex = (path: string) => drafts.findIndex((draft) => { const source = draft.source.trim(); return source === path || source === tilde(path, home); });
  const togglePick = (path: string) => setDrafts((items) => {
    const at = items.findIndex((draft) => { const source = draft.source.trim(); return source === path || source === tilde(path, home); });
    if (at >= 0) { const rest = items.filter((_, index) => index !== at); return rest.length ? rest : [{ source: "", name: "" }]; }
    const empty = items.findIndex((draft) => !draft.source.trim());
    const shown = tilde(path, home);
    return empty >= 0 ? items.map((draft, index) => (index === empty ? { ...draft, source: shown } : draft)) : [...items, { source: shown, name: "" }];
  });
  const cloneTarget = cloneFolderName(query);
  const folderProblem = folderName ? checkFolderName(folderName) : null;
  const typedPath = query.trim().startsWith("/") || query.trim().startsWith("~") ? query.trim() : null;
  const primary: { label: string; submit: (() => void) | null } =
    tab === "existing" ? { label: rows[active]?.added ? "Go to project" : "Open project", submit: rows[active] ? () => void run(() => open({ path: rows[active]!.path }), "Adding project") : typedPath ? () => void run(() => open({ path: typedPath }), "Adding project") : null }
    : tab === "clone" ? { label: "Clone project", submit: isRepoReference(query) ? () => void run(() => clone({ repo: query, location }), `Cloning ${cloneTarget ?? "repository"}`) : null }
    : tab === "new-folder" ? { label: "Create project", submit: !checkFolderName(folderName) ? () => void run(() => newFolder({ name: folderName, location }), `Creating ${folderName.trim()}`) : null }
    : { label: filled.length > 1 ? `Create with ${filled.length} repositories` : "Create project", submit: projectName.trim() && draftsOk ? () => void createIndependentProjectNow() : null };

  // Paseo's keys: Cmd+1 to Cmd+4 (Ctrl off a Mac) switch tabs, the arrows move through Existing's folders.
  const keys = (event: { key: string; metaKey?: boolean; ctrlKey?: boolean; preventDefault(): void }) => {
    const { key, metaKey, ctrlKey } = event;
    if ((isMac() ? metaKey : ctrlKey) && /^[1-4]$/.test(key)) { event.preventDefault(); return setTab(TABS[Number(key) - 1]!.value); }
    if (tab === "existing" && (key === "ArrowDown" || key === "ArrowUp") && rows.length) { event.preventDefault(); setActive((index) => (index + (key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length); }
  };

  // On the document while the dialog is open, as Paseo's own dialogs listen; a View's key events do not reach every client.
  const keysRef = useRef(keys);
  keysRef.current = keys;
  useEffect(() => {
    const doc = (globalThis as { document?: { addEventListener(type: string, listener: (event: never) => void, capture: boolean): void; removeEventListener(type: string, listener: (event: never) => void, capture: boolean): void } }).document;
    if (!doc) return;
    const listener = (event: Parameters<typeof keys>[0]) => keysRef.current(event);
    doc.addEventListener("keydown", listener as never, true);
    return () => doc.removeEventListener("keydown", listener as never, true);
  }, []);

  const locationField = <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
    <View style={{ flex: 1 }}><Field t={t} label="Location" value={location} onChangeText={setLocation} placeholder="~ (your home folder)" icon="Folder" plain disabled={busy} /></View>
    {browse ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) setLocation(path); })} /> : null}
  </View>;
  const needle = typedPath ? "" : query.trim();

  return (
    <Modal open title="Add project" onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
        <View testID="morphise-add-project" style={{ height: compact ? undefined : 560, minHeight: 0, flex: 1 }}>
          <View style={{ flex: 1, minHeight: 0, padding: 24, paddingBottom: 16, gap: 16 }}>
            <Tabs t={t} value={tab} onChange={setTab} disabled={busy} />
            {tab === "existing" ? <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}><Field t={t} value={query} onChangeText={setQuery} placeholder="Search folders, or type a path like ~/code" icon="Search" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} /></View>
                {browse ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) void run(() => open({ path }), "Adding project"); })} /> : null}
              </View>
              <List t={t} empty={suggestions === null ? "Looking for folders..." : rows.length ? null : typedPath ? "No folders here" : "No folders match"} emptyIcon={suggestions === null ? "Loader" : "FolderSearch"} emptyHint={suggestions === null ? undefined : typedPath ? "Press Open project to add this exact path, or type a parent folder ending in /." : "Try part of a folder name, or type a path starting with / or ~."}>
                {rows.map((row, index) => <View key={row.path}>
                  {index === 0 && addedCount ? <GroupLabel t={t} label="Projects" count={addedCount} /> : null}
                  {index === addedCount && !typedPath ? <GroupLabel t={t} label={addedCount ? "Not added yet" : "Folders"} count={rows.length - addedCount} /> : null}
                  <FolderRow t={t} folder={row} needle={needle} detail={tilde(row.path, suggestions?.home ?? "")} active={index === active} onHover={() => setActive(index)} onPress={() => void run(() => open({ path: row.path }), "Adding project")} testID={`morphise-add-project-folder-${index}`} />
                </View>)}
              </List>
            </> : tab === "clone" ? <>
              <Field t={t} label="Repository" value={query} onChangeText={setQuery} placeholder="owner/repo, or a Git URL" icon="GitBranch" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} error={query.trim() && !isRepoReference(query) ? "Use owner/repo, https://..., or git@host:owner/repo" : null} hint="GitHub shorthand clones over HTTPS" />
              {locationField}
              <Destination t={t} label="Clones into" path={cloneTarget ? joinLocation(location, cloneTarget) : null} />
            </> : tab === "new-folder" ? <>
              <Field t={t} label="Folder name" value={folderName} onChangeText={setFolderName} placeholder="my-project" icon="FolderPlus" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} error={folderProblem} />
              {locationField}
              <Destination t={t} label="Creates" path={folderName.trim() && !folderProblem ? joinLocation(location, folderName.trim()) : null} />
            </> : <>
              <Field t={t} label="Project name" value={projectName} onChangeText={setProjectName} placeholder="Checkout" icon="Boxes" autoFocus disabled={busy} />
              <View style={{ flexDirection: "row", gap: 8, padding: 10, borderRadius: t.radius.control, backgroundColor: t.c.surface1 }}>
                <Icon name="GitBranchPlus" size={14} color={t.c.foregroundMuted} />
                <Text style={[t.text.meta, { flex: 1 }]}>Every new workspace gets its own worktree of each repository, all on one branch, in a single folder. Your checkouts are never changed, and Local is not offered.</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                <Text style={t.text.label}>Repositories{filled.length ? ` · ${filled.length}` : ""}</Text>
                <Text style={t.text.meta}>Folder name in each workspace</Text>
              </View>
              <ScrollView style={{ flexGrow: 0, flexShrink: 1, maxHeight: compact ? 220 : 180 }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
                {drafts.map((draft, index) => {
                  const problem = draftProblem(draft, index);
                  const kind = !draft.source.trim() ? "GitBranch" : isCloneUrl(draft.source) ? "Globe" : "FolderGit2";
                  const update = (patch: Partial<Draft>) => setDrafts((items) => items.map((item, at) => (at === index ? { ...item, ...patch } : item)));
                  return <View key={index} style={{ gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View style={{ flex: 1 }}><Field t={t} value={draft.source} onChangeText={(source) => update({ source })} placeholder="Git URL or ~/path" icon={kind} plain disabled={busy} accessibilityLabel={`Repository ${index + 1}`} onSubmit={() => primary.submit?.()} /></View>
                      <View style={{ width: 132 }}><Field t={t} value={draft.name} onChangeText={(name) => update({ name })} placeholder={draft.source.trim() ? memberNameFrom(draft.source) : "folder"} plain disabled={busy} accessibilityLabel={`Folder name for repository ${index + 1}`} /></View>
                      {browse ? <Button t={t} icon="FolderOpen" accessibilityLabel={`Browse for repository ${index + 1}`} disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) update({ source: path }); })} /> : null}
                      <Button t={t} variant="ghost" icon="X" accessibilityLabel={`Remove repository ${index + 1}`} disabled={busy || drafts.length === 1} onPress={() => setDrafts((items) => items.filter((_, at) => at !== index))} />
                    </View>
                    {problem ? <Text style={[t.text.danger, { paddingLeft: 2 }]}>{problem}</Text> : null}
                  </View>;
                })}
                <View style={{ alignSelf: "flex-start" }}><Button t={t} variant="ghost" icon="Plus" label="Add repository" disabled={busy} onPress={() => setDrafts((items) => [...items, { source: "", name: "" }])} /></View>
              </ScrollView>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[t.text.label, { flexShrink: 0 }]}>Add from your projects</Text>
                <View style={{ flex: 1 }}><Field t={t} value={pickQuery} onChangeText={setPickQuery} placeholder="Filter" icon="Search" quiet plain disabled={busy} accessibilityLabel="Filter your projects" /></View>
              </View>
              <List t={t} empty={suggestions === null ? "Looking for projects..." : picks.length ? null : pickQuery.trim() ? "No projects match" : "No projects yet"} emptyIcon={suggestions === null ? "Loader" : "FolderSearch"} emptyHint={suggestions === null ? undefined : "Add repositories above by URL or path instead."}>
                {picks.map((row, index) => {
                  const picked = pickedIndex(row.path) >= 0;
                  return <View key={row.path}>
                    {index === 0 && picks[0]!.added ? <GroupLabel t={t} label="Projects" count={picks.filter((item) => item.added).length} /> : null}
                    {!row.added && (index === 0 || picks[index - 1]!.added) ? <GroupLabel t={t} label="Other repositories" count={picks.filter((item) => !item.added).length} /> : null}
                    <PickRow t={t} folder={row} detail={tilde(row.path, home)} needle={pickQuery.trim()} picked={picked} disabled={busy} onPress={() => togglePick(row.path)} />
                  </View>;
                })}
              </List>
            </>}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 14, borderTopWidth: 1, borderColor: t.c.border }}>
            {error ? <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="CircleAlert" size={14} color={t.c.statusDanger} /><Text accessibilityRole="alert" numberOfLines={2} style={[t.text.danger, { flex: 1 }]}>{error}</Text></View>
            : progress ? <View accessibilityLiveRegion="polite" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="Loader" size={14} color={t.c.foregroundMuted} /><Text style={t.text.meta}>{progress}...</Text></View>
            : <View style={{ flex: 1, flexDirection: "row", gap: 16 }}>
              {tab === "existing" && rows.length && !compact ? <><Hint t={t} keys="↑↓" label="Move" /><Hint t={t} keys="↵" label="Open" /></> : null}
              {!compact ? <Hint t={t} keys={isMac() ? "⌘1–4" : "Ctrl 1–4"} label="Switch" /> : null}
            </View>}
            <Button t={t} variant="primary" label={primary.label} disabled={busy || !primary.submit} onPress={() => primary.submit?.()} />
          </View>
        </View>
      </Modal.Content>
    </Modal>
  );
}
