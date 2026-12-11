import { useEffect, useMemo, useRef, useState } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import { useProjects, useRpc, useSettings, type ProjectRef } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { Pressable, ScrollView, Text, View } from "react-native";
import { addProjectSettings, checkFolderName, cloneProject, createFolderProject, type FolderSuggestion, isRepoReference, type OpenedProject, openFolderProject, suggestFolders } from "../shared/add-project";
import { addIndependentMember, createIndependentProject } from "../shared/independent-projects";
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
  { value: "existing", label: "Existing", icon: "Folder", key: "1" },
  { value: "clone", label: "Clone", icon: "Github", key: "2" },
  { value: "new-folder", label: "New folder", icon: "FolderPlus", key: "3" },
  { value: "independent", label: "Independent", icon: "Boxes", key: "4" },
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

// Paseo's folder rows: a folder icon, the name, the path below in muted text; the active row is filled.
function FolderRow({ t, name, detail, icon = "Folder", active, onPress, onHover, testID }: { t: Tokens; name: string; detail: string; icon?: string; active: boolean; onPress(): void; onHover(): void; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${detail}`} testID={testID} onPress={onPress} onHoverIn={onHover}
      style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, backgroundColor: active ? t.c.surface2 : "transparent" }}>
      <Icon name={icon} size={18} color={t.c.foregroundMuted} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: t.c.foreground, fontSize: fontSize.base }}>{name}</Text>
        <Text numberOfLines={1} style={{ color: t.c.foregroundMuted, fontSize: fontSize.sm }}>{detail}</Text>
      </View>
      {active ? <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: t.c.surface1 }}><Icon name="CornerDownLeft" size={12} color={t.c.foregroundMuted} /></View> : null}
    </Pressable>
  );
}

function List({ t, children, empty }: { t: Tokens; children: React.ReactNode; empty: string | null }) {
  return (
    <View style={{ flex: 1, minHeight: 0, borderRadius: t.radius.panel, backgroundColor: t.c.surface1, overflow: "hidden" }}>
      {empty ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}><Text style={t.text.meta}>{empty}</Text></View> : <ScrollView>{children}</ScrollView>}
    </View>
  );
}

function Hint({ t, keys, label }: { t: Tokens; keys: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ paddingHorizontal: 6, height: 20, justifyContent: "center", borderRadius: 4, borderWidth: 1, borderColor: t.c.border, backgroundColor: t.c.surface1 }}><Text style={{ color: t.c.foregroundMuted, fontSize: 11 }}>{keys}</Text></View>
      <Text style={t.text.meta}>{label}</Text>
    </View>
  );
}

// One repository in the Independent tab: a URL or a path on this host, with its folder name.
type Draft = { source: string };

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
  const [drafts, setDrafts] = useState<Draft[]>([{ source: "" }]);
  const [active, setActive] = useState(0);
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
    if (tab !== "existing") return;
    let live = true;
    const timer = setTimeout(() => void suggest({ query }).then((result) => { if (live) { setSuggestions(result); setActive(0); } }, (reason: unknown) => { if (live) setError(describe(reason)); }), 120);
    return () => { live = false; clearTimeout(timer); };
  }, [tab, query]);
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
    if (!result.ok) { setError(result.error); setBusy(false); return; }
    waiting.current = result.projectId;
    setPending(result.projectId);
  };
  const run = async (action: () => Promise<OpenedProject>) => {
    setBusy(true); setError(null);
    try { finish(await action()); } catch (reason) { setError(describe(reason)); setBusy(false); }
  };

  const createIndependentProjectNow = async () => {
    setBusy(true); setError(null);
    let id: string | null = null;
    try {
      const created = await createIndependent({ name: projectName });
      if (!created.ok) { setError(created.error); setBusy(false); return; }
      id = created.project.id;
      for (const draft of drafts.filter((item) => item.source.trim())) {
        const added = await addMember({ id, source: draft.source.trim() });
        if (!added.ok) throw new Error(`${draft.source.trim()}: ${added.error}`);
      }
      const projectId = created.project.projectId;
      if (!projectId) throw new Error("Paseo did not list the new project");
      finish({ ok: true, projectId, path: created.project.anchor });
    } catch (reason) {
      // The project exists; its added repositories stay, and the error says which one failed so it can be fixed in settings.
      setError(`${describe(reason)}${id ? ". The project was created; add the rest from Settings, General, Independent projects." : ""}`);
      setBusy(false);
    }
  };

  const rows = tab === "existing" ? suggestions?.folders ?? [] : [];
  const typedPath = query.trim().startsWith("/") || query.trim().startsWith("~") ? query.trim() : null;
  const primary: { label: string; submit: (() => void) | null } =
    tab === "existing" ? { label: "Open project", submit: rows[active] ? () => void run(() => open({ path: rows[active]!.path })) : typedPath ? () => void run(() => open({ path: typedPath })) : null }
    : tab === "clone" ? { label: "Clone project", submit: isRepoReference(query) ? () => void run(() => clone({ repo: query, location })) : null }
    : tab === "new-folder" ? { label: "Create project", submit: !checkFolderName(folderName) ? () => void run(() => newFolder({ name: folderName, location })) : null }
    : { label: "Create project", submit: projectName.trim() && drafts.some((item) => item.source.trim()) ? () => void createIndependentProjectNow() : null };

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
    <View style={{ flex: 1 }}><Field t={t} label="Location" value={location} onChangeText={setLocation} placeholder="~ (home folder)" plain disabled={busy} /></View>
    {browse ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) setLocation(path); })} /> : null}
  </View>;

  return (
    <Modal open title="Add project" onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
        <View testID="morphise-add-project" style={{ height: compact ? undefined : 560, minHeight: 0, flex: 1 }}>
          <View style={{ flex: 1, minHeight: 0, padding: 24, paddingBottom: 16, gap: 16 }}>
            <Tabs t={t} value={tab} onChange={setTab} disabled={busy} />
            {tab === "existing" ? <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}><Field t={t} value={query} onChangeText={setQuery} placeholder="Search folders or enter a path" icon="Search" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} /></View>
                {browse ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) void run(() => open({ path })); })} /> : null}
              </View>
              <List t={t} empty={suggestions === null ? "Loading..." : rows.length ? null : typedPath ? "Press Open project to add this path" : "No folders match"}>
                {rows.map((row, index) => <FolderRow key={row.path} t={t} name={row.name} detail={tilde(row.path, suggestions?.home ?? "")} active={index === active} onHover={() => setActive(index)} onPress={() => void run(() => open({ path: row.path }))} testID={`morphise-add-project-folder-${index}`} />)}
              </List>
            </> : tab === "clone" ? <>
              <Field t={t} value={query} onChangeText={setQuery} placeholder="owner/repo or a Git URL" icon="GitBranch" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} hint="Clones into the location below and adds it as a project" />
              {locationField}
            </> : tab === "new-folder" ? <>
              <Field t={t} label="Folder name" value={folderName} onChangeText={setFolderName} placeholder="my-project" plain autoFocus disabled={busy} onSubmit={() => primary.submit?.()} />
              {locationField}
            </> : <>
              <Field t={t} label="Project name" value={projectName} onChangeText={setProjectName} placeholder="Checkout" autoFocus disabled={busy} hint="Each new workspace gets a worktree of every repository on its own branch. Local is not offered." />
              <Text style={t.text.label}>Repositories</Text>
              <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ gap: 8 }}>
                {drafts.map((draft, index) => (
                  <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ flex: 1 }}><Field t={t} value={draft.source} onChangeText={(source) => setDrafts((items) => items.map((item, at) => (at === index ? { source } : item)))} placeholder="Git URL, or a path on this host" icon="GitBranch" plain disabled={busy} accessibilityLabel={`Repository ${index + 1}`} /></View>
                    {browse ? <Button t={t} icon="FolderOpen" accessibilityLabel={`Browse for repository ${index + 1}`} disabled={busy} onPress={() => void pickFolder().then((path) => { if (path) setDrafts((items) => items.map((item, at) => (at === index ? { source: path } : item))); })} /> : null}
                    {drafts.length > 1 ? <Button t={t} variant="ghost" icon="X" accessibilityLabel={`Remove repository ${index + 1}`} disabled={busy} onPress={() => setDrafts((items) => items.filter((_, at) => at !== index))} /> : null}
                  </View>
                ))}
                <View style={{ alignSelf: "flex-start" }}><Button t={t} variant="ghost" icon="Plus" label="Add repository" disabled={busy} onPress={() => setDrafts((items) => [...items, { source: "" }])} /></View>
              </ScrollView>
            </>}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 14, borderTopWidth: 1, borderColor: t.c.border }}>
            {error ? <Text accessibilityRole="alert" numberOfLines={2} style={[t.text.danger, { flex: 1 }]}>{error}</Text> : <View style={{ flex: 1, flexDirection: "row", gap: 16 }}>
              {tab === "existing" && rows.length && !compact ? <Hint t={t} keys="↑↓" label="Move" /> : null}
              {!compact ? <Hint t={t} keys={isMac() ? "⌘1–4" : "Ctrl 1–4"} label="Switch" /> : null}
            </View>}
            <Button t={t} variant="primary" label={busy ? `${primary.label}...` : primary.label} disabled={busy || !primary.submit} onPress={() => primary.submit?.()} />
          </View>
        </View>
      </Modal.Content>
    </Modal>
  );
}
