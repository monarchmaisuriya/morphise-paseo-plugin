import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { githubProjects, githubProjectItems } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { Button, Field, Select, type Tokens } from "./ui/kit";

export function TaskProjects({ t, text, action }: { t: Tokens; text: string; action(item: RemoteItem): void }) {
  const list = useRpc(githubProjects), items = useRpc(githubProjectItems);
  const [ownerText, setOwnerText] = useState("@me");
  const [owner, setOwner] = useState("@me");
  const [number, setNumber] = useState("");
  const projects = useQuery({ queryKey: ["morphise", "github-projects", owner], queryFn: () => list({ owner }), retry: false });
  const project = projects.data?.ok ? projects.data.projects.find((value) => String(value.number) === number) : null;
  const content = useQuery({ queryKey: ["morphise", "github-project-items", owner, number], queryFn: () => items({ owner: project?.owner ?? owner, number: Number(number) }), enabled: !!project, retry: false });
  return <View style={{ gap: 12, padding: 16 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Field t={t} label="Projects owner" value={ownerText} onChangeText={setOwnerText} maxLength={39} /><Button t={t} label="Load projects" onPress={() => { setOwner(ownerText.trim() || "@me"); setNumber(""); void projects.refetch(); }} /></View>
    <Text style={t.text.meta}>Shows up to 100 projects and 100 items per project. Project access requires GitHub's read:project scope. Authentication is never changed automatically.</Text>
    {projects.isPending ? <Text style={t.text.meta}>Loading GitHub Projects…</Text> : null}{projects.error ? <Text style={t.text.danger}>{String(projects.error)}</Text> : null}{projects.data && !projects.data.ok ? <Text style={t.text.danger}>{projects.data.error}</Text> : null}
    {projects.data?.ok ? <><Select t={t} label="GitHub project" value={number} onChange={setNumber} placeholder="Choose a project" options={projects.data.projects.map((value) => ({ value: String(value.number), label: value.title }))} />{!projects.data.projects.length ? <Text style={t.text.meta}>No accessible projects for this owner.</Text> : null}<Text style={t.text.meta}>{projects.data.projects.length} of {projects.data.total} projects loaded</Text></> : null}
    {project ? <Button t={t} icon="ArrowUpRight" label="Open project on GitHub" onPress={() => void openExternalUrl(project.url)} /> : null}
    {content.isFetching ? <Text style={t.text.meta}>Loading project items…</Text> : null}{content.error ? <Text style={t.text.danger}>{String(content.error)}</Text> : null}{content.data && !content.data.ok ? <Text style={t.text.danger}>{content.data.error}</Text> : null}
    {content.data?.ok ? <><Text style={t.text.meta}>{content.data.items.length} of {content.data.total} items loaded</Text>{content.data.items.filter((item) => !text || item.title.toLowerCase().includes(text.toLowerCase())).map((item) => <View key={item.id} style={{ gap: 6, paddingVertical: 12, borderBottomWidth: 1, borderColor: t.c.border }}><Text style={t.text.row}>{item.title}</Text><Text style={t.text.meta}>{item.status} · {item.kind}{item.repo ? ` · ${item.repo} #${item.number}` : ""}</Text>{item.url ? <View style={{ flexDirection: "row", gap: 8 }}><Button t={t} label="Open item" onPress={() => void openExternalUrl(item.url!)} />{item.kind !== "draft" ? <Button t={t} label="Item actions" onPress={() => action({ service: "github", kind: item.kind === "pr" ? "pr" : "issue", title: item.title, url: item.url!, repo: item.repo, number: item.number, key: "" })} /> : null}</View> : null}</View>)}</> : null}
  </View>;
}
