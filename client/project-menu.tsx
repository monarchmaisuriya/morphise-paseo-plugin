// Pages of a project heading's menu that change the project through Paseo's CLI on the daemon (server/project-actions.ts):
// Rename, Change folder and Open in editor. Paseo has no way to move a project to another folder, so Change folder registers
// the new folder as a project and carries Morphise's own state across; chats stay with the old project.
import { useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { checkProjectName } from "../shared/independent-projects";
import { projectNotesSettings, withProjectNote } from "../shared/notes";
import type { RelocateProjectResult } from "../shared/project-actions";
import type { ValueStore } from "./profile-store";
import { Button, Field, MenuItem, type Tokens } from "./ui/kit";
import { desktopApp, pickFolder } from "./web";

export type FolderEditor = "vscode" | "cursor" | "zed";
const FOLDER_EDITORS: readonly string[] = ["vscode", "cursor", "zed"];

export interface ProjectMenuDeps {
  rename(projectId: string, name: string | null): Promise<{ ok: true } | { ok: false; error: string }>;
  relocate(projectId: string, path: string): Promise<RelocateProjectResult>;
  // Editors installed on the daemon's computer.
  editors(): Promise<readonly { id: string; label: string }[]>;
  openFolder(path: string, editor: FolderEditor): Promise<void>;
  reveal(path: string): Promise<{ ok: true } | { ok: false; reason: string }>;
  // Ids of the daemon's projects whose folder is gone, read again on focus and after each change here.
  missing: ValueStore<ReadonlySet<string>>;
  refresh(): void;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function RenameProjectPage({ t, projectId, title, deps, onBack, onDone }: { t: Tokens; projectId: string; title: string; deps: ProjectMenuDeps; onBack(): void; onDone(): void }) {
  const toast = useToast();
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (next: string | null) => {
    if (busy) return;
    if (next !== null) {
      const invalid = checkProjectName(next);
      if (invalid) return setError(invalid);
      if (next.trim() === title) return onDone();
    }
    setBusy(true);
    void deps.rename(projectId, next).then(
      (result) => {
        setBusy(false);
        if (!result.ok) return setError(result.error);
        deps.refresh();
        toast.show(next === null ? `${title} uses its folder name again` : `Renamed ${title} to ${next.trim()}`);
        onDone();
      },
      (failure: unknown) => {
        setBusy(false);
        setError(describe(failure));
      },
    );
  };
  return (
    <View style={{ gap: 4 }}>
      <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Rename" onPress={onBack} />
      <View style={{ padding: 8, gap: 8 }}>
        <Field t={t} autoFocus value={name} onChangeText={(text) => { setName(text); setError(null); }} onSubmit={() => run(name)} maxLength={80} disabled={busy} accessibilityLabel={`New name for the project ${title}`} placeholder="Project name" error={error ?? undefined} />
        <Button t={t} variant="primary" label={busy ? "Renaming…" : "Rename"} disabled={busy} onPress={() => run(name)} />
        <MenuItem t={t} icon="RotateCcw" label="Use the folder's name" disabled={busy} onPress={() => run(null)} />
      </View>
    </View>
  );
}

export interface Relocated {
  projectId: string;
  existed: boolean;
}

export function ChangeFolderPage({ t, projectId, title, rootPath, missing, deps, onBack, onRelocated }: { t: Tokens; projectId: string; title: string; rootPath: string | null; missing: boolean; deps: ProjectMenuDeps; onBack(): void; onRelocated(result: Relocated): void }) {
  const toast = useToast();
  const notes = useSettings(projectNotesSettings);
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The project note is a host setting read here, so it is copied here; the group and colour are copied by the caller.
  const copyNote = async (to: string): Promise<string | null> => {
    if (notes.status !== "ready") return notes.status === "loading" ? "The project note was still loading, so it was not copied" : null;
    const text = notes.values.notes[projectId];
    if (!text || notes.values.notes[to]) return null;
    const saved = await notes.save(withProjectNote(notes.values, to, text), notes.revision).catch(() => false);
    return saved ? null : `The project note was not copied: ${notes.saveError ?? "it changed elsewhere"}`;
  };
  const submit = (target: string) => {
    if (busy) return;
    if (!target.trim()) return setError("Enter a folder");
    setBusy(true);
    setError(null);
    void deps.relocate(projectId, target.trim()).then(
      async (result) => {
        if (!result.ok) {
          setBusy(false);
          return setError(result.error);
        }
        const warnings = [...result.warnings, ...(result.existed ? [] : [await copyNote(result.projectId)].filter((warning): warning is string => warning !== null))];
        setBusy(false);
        deps.refresh();
        const outcome = result.existed ? `${result.path} was already a project; its settings were kept` : `Registered ${result.path} as a project`;
        if (warnings.length) toast.error(`${outcome}. ${warnings.join(". ")}`);
        else toast.show(outcome);
        onRelocated({ projectId: result.projectId, existed: result.existed });
      },
      (failure: unknown) => {
        setBusy(false);
        setError(describe(failure));
      },
    );
  };
  return (
    <View style={{ gap: 4 }}>
      <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Change folder" onPress={onBack} />
      <View style={{ padding: 8, gap: 8 }}>
        <Text style={t.text.small}>{missing ? `${title}'s folder is gone${rootPath ? `: ${rootPath}` : ""}.` : rootPath ? `Now: ${rootPath}` : ""}</Text>
        <Text style={t.text.small}>
          Paseo can't move a project, so this adds the new folder as a project and copies its name, group, colour, icon, note and New workspace defaults. Chats and workspaces stay with {title}; you can remove it next.
        </Text>
        <Field t={t} autoFocus value={path} onChangeText={(text) => { setPath(text); setError(null); }} onSubmit={() => submit(path)} disabled={busy} accessibilityLabel={`New folder for ${title}`} placeholder="~/path/to/folder" error={error ?? undefined} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {desktopApp() ? <Button t={t} icon="FolderOpen" label="Browse" disabled={busy} onPress={() => void pickFolder().then((picked) => { if (picked) { setPath(picked); submit(picked); } })} /> : null}
          <Button t={t} variant="primary" label={busy ? "Adding…" : "Use this folder"} disabled={busy} onPress={() => submit(path)} />
        </View>
      </View>
    </View>
  );
}

export function OpenInEditorPage({ t, rootPath, deps, onBack, onDone }: { t: Tokens; rootPath: string; deps: ProjectMenuDeps; onBack(): void; onDone(): void }) {
  const toast = useToast();
  const [editors, setEditors] = useState<readonly { id: string; label: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // TextEdit opens files only, so it is not offered for a folder.
    deps.editors().then((found) => live && setEditors(found.filter((editor) => FOLDER_EDITORS.includes(editor.id))), (failure: unknown) => live && setError(describe(failure)));
    return () => {
      live = false;
    };
  }, []);
  return (
    <View style={{ gap: 4 }}>
      <MenuItem t={t} icon="ChevronLeft" label="Back" hint="Open in editor" onPress={onBack} />
      {error ? <Text accessibilityRole="alert" style={[t.text.danger, { padding: 8 }]}>{error}</Text> : editors === null ? <Text style={[t.text.small, { padding: 8 }]}>Looking for editors…</Text> : editors.length === 0 ? <Text style={[t.text.small, { padding: 8 }]}>No VS Code, Cursor or Zed found on the daemon's computer.</Text> : editors.map((editor) => (
        <MenuItem
          key={editor.id}
          t={t}
          icon="Code"
          label={editor.label}
          onPress={() => {
            onDone();
            deps.openFolder(rootPath, editor.id as FolderEditor).then(() => toast.show(`Opening in ${editor.label} on the daemon's computer`), (failure: unknown) => toast.error(`Could not open ${editor.label}: ${describe(failure)}`));
          }}
        />
      ))}
    </View>
  );
}
