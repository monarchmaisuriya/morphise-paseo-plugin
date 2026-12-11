import { useEffect, useState } from "react";
import { useRpc, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsRow } from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { addIndependentMember, createIndependentProject, type IndependentProject, listIndependentProjects, removeIndependentMember } from "../shared/independent-projects";
import { SettingsSection } from "./settings-section";
import { tokens } from "./ui/kit";

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Independent projects: create one, then add Git repositories by URL or by path on this host. Each new workspace in the project
 * is a folder with one worktree per repository on the workspace's branch. Built only from Paseo's settings components.
 */
export function IndependentProjectsSettings({ theme, layout }: PluginSurfaceProps) {
  const t = tokens(theme, layout.compact);
  const list = useRpc(listIndependentProjects), create = useRpc(createIndependentProject), add = useRpc(addIndependentMember), remove = useRpc(removeIndependentMember);
  const [projects, setProjects] = useState<IndependentProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [sources, setSources] = useState<Record<string, string>>({});
  // Inputs keep their own text; a new key clears one after a successful add or create.
  const [round, setRound] = useState(0);

  const load = async () => {
    try { setProjects((await list({})).projects); setError(null); }
    catch (reason) { setError(`Could not read independent projects: ${describe(reason)}`); }
  };
  useEffect(() => { void load(); }, []);

  const run = async (key: string, action: () => Promise<{ ok: true; project: IndependentProject } | { ok: false; error: string }>) => {
    setBusy(key); setError(null);
    try {
      const result = await action();
      if (!result.ok) return setError(result.error);
      setRound((value) => value + 1);
      await load();
    } catch (reason) {
      setError(describe(reason));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SettingsSection title="Independent projects" info="A project made of several Git repositories. Every new workspace in it gets its own folder with a fresh worktree of each repository on the workspace's branch, so your own checkouts are never changed. Local is not offered. Add a repository by Git URL (Morphise keeps its own copy) or by the full path of a repository on this host.">
      {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
      <SettingsCard>
        <SettingsInput key={`name-${round}`} label="New project" hint="Shown in Paseo's project list" initialValue="" placeholder="Checkout" onChangeText={setName} disabled={busy !== null} />
        <SettingsAction label="Create project" hint={name.trim() ? `Creates ${name.trim()}` : "Enter a name first"} actionLabel={busy === "create" ? "Creating..." : "Create"} disabled={busy !== null || !name.trim()} onPress={() => void run("create", () => create({ name }))} />
      </SettingsCard>
      {projects === null && !error ? <Text style={t.text.meta}>Loading...</Text> : null}
      {projects?.length === 0 ? <Text style={t.text.meta}>No independent projects yet</Text> : null}
      {projects?.map((project) => {
        const source = sources[project.id] ?? "";
        return (
          <SettingsCard key={project.id} testID={`independent-project-${project.id}`}>
            <SettingsRow label={project.name} hint={project.projectId ? `${project.members.length} ${project.members.length === 1 ? "repository" : "repositories"}` : "Not in Paseo's project list on this host"} />
            {project.members.length === 0 ? <SettingsRow label="No repositories yet" hint="Workspaces start with an empty folder until you add one" /> : null}
            {project.members.map((member) => (
              <SettingsAction key={member.name} label={member.name} hint={member.source} actionLabel={busy === `${project.id}:${member.name}` ? "Removing..." : "Remove"} disabled={busy !== null} onPress={() => void run(`${project.id}:${member.name}`, () => remove({ id: project.id, name: member.name }))} />
            ))}
            <SettingsInput key={`source-${project.id}-${round}`} label={`Add a repository to ${project.name}`} hint="Git URL, or the full path of a repository on this host" initialValue="" placeholder="git@github.com:acme/web.git" onChangeText={(text) => setSources((current) => ({ ...current, [project.id]: text }))} disabled={busy !== null} />
            <SettingsAction label="Add repository" hint={busy === `${project.id}:add` ? "Cloning can take a minute for a large repository" : "Existing workspaces keep their repositories"} actionLabel={busy === `${project.id}:add` ? "Adding..." : "Add"} disabled={busy !== null || !source.trim()} onPress={() => void run(`${project.id}:add`, () => add({ id: project.id, source }))} />
          </SettingsCard>
        );
      })}
    </SettingsSection>
  );
}
