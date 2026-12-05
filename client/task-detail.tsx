import { useRpc } from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { Markdown, Modal } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { githubDetail, githubIdentity, jiraConnectionIdentity, jiraDetail, type GithubItem, type JiraItem, type RemoteAttachment } from "../shared/connections";
import { remoteTask } from "../shared/task-ops";
import type { RemoteItem } from "../shared/task-views";
import { formatDue } from "../shared/time-text";
import { useValue } from "./profile-store";
import { ReminderPicker } from "./reminder-picker";
import type { SurfaceDeps } from "./task-surfaces";
import { tasksOf } from "./task-store";
import { Button, Icon, PopoverHost, PropertyRow, Segmented, type Tokens } from "./ui/kit";
import { ServiceIcon } from "./task-icons";
import { remoteDetailWidth } from "./web";
import { AttachmentViewer, TaskAttachments } from "./task-attachments";
import { openLink } from "./open-link";

export type DetailSection = "overview" | "context" | "actions";
export type RemoteSelection = RemoteItem & { github?: GithubItem; jira?: JiraItem };
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function RemoteDetail({ item, section: initial, deps, t, theme, scope, account, connection, close, workspace, remote }: { item: RemoteSelection; section: DetailSection; deps: SurfaceDeps; t: Tokens; theme: PluginTheme; scope: string; account: string; connection: string; close(): void; workspace(): void; remote(): void }) {
  useEffect(remoteDetailWidth, []);
  const [section, setSection] = useState(initial);
  const [attachment, setAttachment] = useState<RemoteAttachment | null>(null);
  const [reminding, setReminding] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const readGithub = useRpc(githubDetail), readJira = useRpc(jiraDetail);
  const checkGithub = useRpc(githubIdentity), checkJira = useRpc(jiraConnectionIdentity);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const enter = async (run: () => void) => {
    if (checking) return;
    setChecking(true);
    setLinkError(null);
    try {
      if (item.service === "github") { const identity = await checkGithub({}); if (!identity.ok) throw new Error(identity.error); if (identity.login !== account) throw new Error("GitHub account changed. Close details and refresh Tasks before continuing."); }
      else { const identity = await checkJira({}); if (identity.identity !== connection) throw new Error("Jira connection changed. Close details and refresh Tasks before continuing."); }
      if (mounted.current) run();
    } catch (error) { if (mounted.current) setLinkError(message(error)); }
    finally { if (mounted.current) setChecking(false); }
  };
  const github = useQuery({ queryKey: ["morphise", "github-detail", scope, item.repo, item.number], queryFn: async () => { const identity = await checkGithub({}); if (!identity.ok) throw new Error(identity.error); if (identity.login !== account) throw new Error("GitHub account changed. Close details and refresh Tasks."); return readGithub({ repo: item.repo, number: item.number }); }, enabled: item.service === "github", retry: false, refetchOnWindowFocus: false });
  const jira = useQuery({ queryKey: ["morphise", "remote-jira-detail", scope, connection, item.key], queryFn: () => readJira({ key: item.key, connection }), enabled: item.service === "jira" && connection !== "disconnected", retry: false, refetchOnWindowFocus: false });
  const query = item.service === "github" ? github : jira;
  const result = query.data;
  const taskState = useValue(deps.tasks);
  const task = remoteTask(tasksOf(taskState), item.url);
  const description = result?.ok ? item.service === "jira" && "descriptionMarkdown" in result ? result.descriptionMarkdown ?? result.description : result.description : "";
  const formatted = item.service === "github" || result?.ok && "descriptionMarkdown" in result && typeof result.descriptionMarkdown === "string";
  const gh = github.data?.ok ? github.data : null;
  const heading = result?.ok ? "title" in result ? result.title : result.summary : item.title;
  const facts: [string, string, string][] = item.service === "github" ? [
    ["Github", "Repository", item.repo], ["CircleDot", "State", gh?.state ?? item.github?.state ?? "Not loaded"],
    ["UserRound", "Author", gh?.author ?? item.github?.author ?? "Not loaded"], ["Users", "Assignees", gh ? gh.assignees.join(", ") || "Unassigned" : "Not loaded"],
    ["Tag", "Labels", gh ? gh.labels.join(", ") || "No labels" : item.github?.labels.map((label) => label.name).join(", ") || "Not loaded"],
    ...(item.kind === "pr" ? [["GitPullRequest", "Draft", item.github ? item.github.draft ? "Draft" : "Ready for review" : "See GitHub"], ["CircleCheck", "Checks", item.github?.checks ?? "Not loaded"], ["UserRoundCheck", "Review", item.github?.review ?? "No decision"], ["GitMerge", "Mergeability", item.github?.mergeable ?? "Not checked"]] as [string, string, string][] : []),
    ["Clock", "Updated", gh?.updated ?? item.github?.updatedAt ?? "Not loaded"],
  ] : [["PanelsTopLeft", "Issue", item.key], ["CircleDot", "Status", item.jira?.status ?? "See Jira"], ["Flag", "Priority", item.jira?.priority ?? "No priority"], ["UserRound", "Assignee", item.jira?.assignee ?? "Unassigned"], ["FileText", "Type", item.jira?.type ?? "Issue"], ["Clock", "Updated", jira.data?.ok ? jira.data.updated : item.jira?.updated ?? "Not loaded"]];
  return <Modal open title={item.service === "github" ? `${item.repo} #${item.number}` : item.key} icon={<ServiceIcon service={item.service} size={20} color={t.c.foreground} />} onOpenChange={(open) => { if (!open) close(); }}><Modal.Content contentContainerStyle={{ gap: 20 }}><PopoverHost><View testID="remote-item-detail" style={{ gap: 20 }}>
    {attachment ? <AttachmentViewer attachment={attachment} item={item} connection={connection} t={t} close={() => setAttachment(null)} /> : null}
    <View style={{ gap: 20, display: attachment ? "none" : "flex" }}>
    <View style={{ gap: 10 }}>
      <Text selectable style={[t.text.title, { fontSize: 20, lineHeight: 28 }]}>{heading}</Text>
      <Text style={t.text.meta}>{item.service === "github" ? item.kind === "pr" ? "Pull request" : "GitHub issue" : item.jira?.type ?? "Jira issue"}</Text>
      <Segmented<DetailSection> t={t} label="Item details" value={section} onChange={setSection} options={[{ value: "overview", label: "Overview", icon: "FileText" }, { value: "context", label: "Context", icon: "ListFilter" }, { value: "actions", label: "Actions", icon: "SlidersHorizontal" }]} />
    </View>
    {section === "overview" ? <View style={{ gap: 20 }}>
      <View style={{ gap: 8 }}><Text style={t.text.heading}>Description</Text>
        {query.isPending ? <Text style={t.text.meta}>{item.service === "jira" && connection === "disconnected" ? "Reconnect Jira to load this description" : "Loading description…"}</Text> : null}
        {query.error || result && !result.ok ? <View style={{ gap: 8 }}><Text accessibilityRole="alert" style={t.text.danger}>{query.error ? message(query.error) : result && !result.ok ? result.error : ""}</Text><Button t={t} label="Retry description" icon="RefreshCw" disabled={query.isFetching} onPress={() => void query.refetch()} /></View> : null}
        {result?.ok ? description ? formatted ? <Markdown>{description}</Markdown> : <Text selectable style={t.text.body}>{description}</Text> : <Text style={t.text.meta}>No description</Text> : null}
      </View>
      <View style={{ gap: 10, borderTopWidth: 1, borderColor: t.c.border, paddingTop: 16 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}><View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="AlarmClock" size={16} color={task?.reminder ? t.c.statusWarning : t.c.foregroundMuted} /><Text style={t.text.heading}>Reminder</Text></View><Button t={t} icon={reminding ? "ChevronUp" : "AlarmClockPlus"} label={reminding ? "Hide reminder controls" : task?.reminder ? "Change reminder" : "Remind me"} disabled={taskState.event?.status !== "ready" || !!taskState.connectionError} onPress={() => setReminding(!reminding)} /></View>
        <Text style={t.text.meta}>{task?.reminder ? formatDue(task.reminder, new Date()) : "No reminder set"}</Text>
        <Text style={t.text.small}>Saved in Morphise Tasks on this host. GitHub and Jira are not changed. Keep a Paseo app connected for alerts.</Text>
        {taskState.connectionError || taskState.event?.status !== "ready" ? <Text accessibilityRole="alert" style={t.text.danger}>{taskState.connectionError ?? "Waiting for the task list before changing reminders"}</Text> : null}
        {reminding && taskState.event?.status === "ready" && !taskState.connectionError ? <ReminderPicker deps={deps} target={{ kind: "remote", url: item.url, title: item.title }} title={item.key || `${item.repo} #${item.number}`} theme={theme} compact={t.compact} embedded onDone={() => setReminding(false)} /> : null}
        {task ? <Button t={t} variant="ghost" icon="ListTodo" label="Open reminder task" onPress={() => { close(); deps.openTask(task.id); }} /> : null}
      </View>
      {result?.ok && result.attachments ? <TaskAttachments attachments={result.attachments} count={result.attachmentCount ?? result.attachments.length} item={item} connection={connection} t={t} open={setAttachment} /> : null}
    </View> : section === "context" ? <View style={{ gap: 8 }}><Text style={t.text.meta}>List status is a snapshot. Remote actions check the service again before submission.</Text>{facts.map(([icon, label, value]) => <PropertyRow key={label} t={t} icon={icon} label={label}><Text selectable style={t.text.body}>{value}</Text></PropertyRow>)}</View> : <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}><Text style={t.text.heading}>Work in Paseo</Text><Text style={t.text.meta}>Choose a destination and review it before creating anything.</Text></View><Button t={t} icon="FolderPlus" label="Create workspace" disabled={checking} onPress={() => void enter(workspace)} />
      {item.kind === "pr" || item.service === "jira" ? <View style={{ gap: 10, borderTopWidth: 1, borderColor: t.c.border, paddingTop: 16 }}><Text style={t.text.heading}>{item.kind === "pr" ? "Pull request" : "Jira ticket"}</Text><Text style={t.text.meta}>{item.kind === "pr" ? "Review the current head and merge method. A separate confirmation is required." : "Review edits or available status transitions. Nothing is submitted until you confirm."}</Text><Button t={t} icon={item.kind === "pr" ? "GitMerge" : "Pencil"} label={item.kind === "pr" ? "Review merge" : "Edit ticket / change status"} disabled={checking || item.service === "jira" && connection === "disconnected"} onPress={() => void enter(remote)} /></View> : null}
      <Button t={t} variant="ghost" icon="AlarmClock" label="Manage reminder" onPress={() => { setSection("overview"); setReminding(true); }} />
    </View>}
    {linkError ? <Text accessibilityRole="alert" style={t.text.danger}>{linkError}</Text> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderColor: t.c.border, paddingTop: 12 }}><Button t={t} variant="ghost" icon="ArrowUpRight" label={`Open on ${item.service === "github" ? "GitHub" : "Jira"}`} onPress={() => { setLinkError(null); void openLink(item.url).catch((error) => setLinkError(message(error))); }} /><Button t={t} label="Close details" onPress={close} /></View>
    </View>
  </View></PopoverHost></Modal.Content></Modal>;
}
