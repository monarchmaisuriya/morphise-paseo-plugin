import { useRpc } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { projectRepository } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { newTaskId } from "./board/card-editor";
import { projectsOf } from "./dispatch-options";
import { useValue } from "./profile-store";
import type { SurfaceDeps } from "./task-surfaces";
import { Button, Icon, PopoverHost, Select, type Tokens } from "./ui/kit";

export function TaskWorkspace({ item, deps, t, close, open, back }: { item: RemoteItem; deps: SurfaceDeps; t: Tokens; close(): void; open(id: string): void; back?(): void }) {
  const projects = projectsOf(useValue(deps.workspaces)).filter((project) => project.kind === "git");
  const [projectId, setProjectId] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const pending = useRef(false);
  const [taskId] = useState(newTaskId);
  const project = projects.find((value) => value.id === projectId);
  const checkRepo = useRpc(projectRepository);
  const repository = useQuery({ queryKey: ["morphise", "task-project-repo", projectId], queryFn: () => checkRepo({ projectId }), enabled: !!project && item.kind === "pr", retry: false });
  const matches = item.kind !== "pr" || repository.data?.ok && repository.data.repo === item.repo.toLowerCase();
  const mutation = useMutation({ retry: false, mutationFn: async () => {
    if (!project || !matches) throw new Error("Choose a matching Git project before creating a workspace");
    if (pending.current) throw new Error("Workspace operation is already in progress");
    pending.current = true;
    setAttempted(true);
    try {
    let workspaceId = created;
    if (!workspaceId) {
      // Recheck repo at submission; a stale preview must not checkout the same PR number in another repository.
      if (item.kind === "pr") {
        const fresh = await checkRepo({ projectId });
        if (!fresh.ok || fresh.repo !== item.repo.toLowerCase()) throw new Error("Project repository changed or does not match this pull request");
      }
      const workspace = await deps.client.paseo.workspaces.create({ title: `${item.key || `#${item.number}`} ${item.title}`.slice(0, 200), source: item.kind === "pr" ? { kind: "worktree", projectId, cwd: project.rootPath, action: "checkout", checkoutSource: { kind: "change_request", forge: "github", number: item.number } } : { kind: "worktree", projectId, cwd: project.rootPath, action: "branch-off" } });
      workspaceId = workspace.id;
      setCreated(workspaceId);
    }
    await deps.apply({ kind: "addTask", task: { id: taskId, title: item.title.slice(0, 200), description: `Source: ${item.url}`, links: { url: item.url, workspaceId } } });
    return workspaceId;
    } finally { pending.current = false; }
  } });
  return <Modal open title="Create workspace from item" icon={<Icon name="FolderPlus" color={t.c.foreground} size={20} />} onOpenChange={(value) => { if (!value && !mutation.isPending) close(); }}><Modal.Content><PopoverHost><View style={{ gap: 12 }}>
    {back ? <Button t={t} variant="ghost" icon="ArrowLeft" label="Back to details" disabled={mutation.isPending || attempted} onPress={back} /> : null}
    <Text style={t.text.heading}>{item.title}</Text><Text style={t.text.meta}>{item.url}</Text>
    {!created && !attempted ? <Select t={t} label="Destination project" value={projectId} onChange={setProjectId} placeholder="Choose an existing Git project" options={projects.map((value) => ({ value: value.id, label: `${value.name} · ${value.rootPath}` }))} /> : null}
    {!projects.length ? <Text style={t.text.meta}>Open a Git project in Paseo first.</Text> : null}
    <Text style={t.text.body}>{item.kind === "pr" ? "Checks out this pull request in an isolated worktree of the matching repository." : "Creates an isolated worktree from the selected project's default base."} No agent is started. A local task links the workspace back to this item.</Text>
    {repository.error ? <Text style={t.text.danger}>{String(repository.error)}</Text> : null}{repository.data && !repository.data.ok ? <Text style={t.text.danger}>{repository.data.error}</Text> : null}{project && item.kind === "pr" && repository.data?.ok && !matches ? <Text style={t.text.danger}>Repository mismatch: expected {item.repo}, got {repository.data.repo ?? "a non-GitHub origin"}.</Text> : null}
    {mutation.error ? <Text style={t.text.danger}>{String(mutation.error)}{created ? ` Workspace ${created} already exists; retry only saves the source link.` : " If creation timed out, inspect Paseo before creating another workspace."}</Text> : null}
    {created ? <Text style={t.text.body}>Workspace created: {created}</Text> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}><Button t={t} label="Close" disabled={mutation.isPending} onPress={close} />{created ? <Button t={t} label="Open workspace" onPress={() => open(created)} /> : null}{mutation.isSuccess ? null : created ? <Button t={t} label="Save source link only" disabled={mutation.isPending} onPress={() => mutation.mutate()} /> : !attempted ? <Button t={t} variant="primary" label={mutation.isPending ? "Creating…" : "Create isolated workspace"} disabled={!project || !matches || repository.isFetching || mutation.isPending} onPress={() => mutation.mutate()} /> : null}</View>
  </View></PopoverHost></Modal.Content></Modal>;
}
