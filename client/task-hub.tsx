import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useRpc, useSettings } from "@getpaseo/plugin/client";
import { Modal, SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { dueCount } from "../shared/board";
import { githubCreate, githubList, githubRepos, jiraCreate, jiraIssueTypes, jiraList, jiraProjects, jiraStatus, jiraConnectionIdentity, githubIdentity, type GithubItem, type JiraItem, type JiraTab } from "../shared/connections";
import { TASKS_SCREEN_ID, tasksRoute } from "../shared/task-navigation";
import { TasksBoard } from "./board/board";
import { CardEditor } from "./board/card-editor";
import { firstOpenColumn } from "../shared/task-ops";
import { workbenchSettings, useDeviceChoice } from "./device-choices";
import { useValue } from "./profile-store";
import { useReminderClock } from "./reminder-clock";
import { claimTaskLink, LINK_INSTANCE } from "./task-link";
import type { SurfaceDeps } from "./task-surfaces";
import { tasksOf } from "./task-store";
import { Button, Field, Icon, IconButton, PopoverHost, Segmented, Select, type Tokens, useTokens } from "./ui/kit";
import { ServiceIcon } from "./task-icons";
import { TaskProjects } from "./task-projects";
import { RemoteAction } from "./task-remote-actions";
import { TaskWorkspace } from "./task-workspace";
import { SavedViews, useTaskViews } from "./task-saved-views";
import { taskCriteriaSchema, taskViewScope, type TaskCriteria, type RemoteItem } from "../shared/task-views";

type Source = "tasks" | "github" | "jira";
const usedLinks = new Set<string>();
const SOURCES = [{ value: "tasks" as const, label: "Tasks", icon: "ListTodo" }, { value: "github" as const, label: "GitHub", icon: "Github" }, { value: "jira" as const, label: "Jira", icon: "PanelsTopLeft" }];
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
const age = (value: string) => { const ms = Date.parse(value); return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "Unknown"; };

function Notice({ t, children }: { t: Tokens; children: string }) {
  return <Text accessibilityRole="alert" style={[t.text.meta, { padding: 16 }]}>{children}</Text>;
}

function PageButtons({ t, page, previous, next, busy }: { t: Tokens; page: number; previous(): void; next: (() => void) | null; busy: boolean }) {
  return <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 10, padding: 12 }}>
    <Text style={t.text.meta}>Page {page + 1}</Text>
    <Button t={t} label="Previous" icon="ChevronLeft" disabled={!page || busy} onPress={previous} />
    <Button t={t} label="Next" icon="ChevronRight" disabled={!next || busy} onPress={() => next?.()} />
  </View>;
}

function GithubView({ text, t, refresh, criteria, update, action, account }: { text: string; t: Tokens; refresh: number; criteria: TaskCriteria; update(value: Partial<TaskCriteria>): void; action(item: RemoteItem): void; account: string }) {
  const list = useRpc(githubList);
  const kind = criteria.githubKind === "projects" ? "pr" : criteria.githubKind;
  const state = criteria.githubState;
  const scope = JSON.stringify([account, kind, state, text, refresh]);
  const [paging, setPaging] = useState<{ scope: string; cursors: (string | null)[] }>({ scope, cursors: [null] });
  const cursors = paging.scope === scope ? paging.cursors : [null];
  const setCursors = (change: (values: (string | null)[]) => (string | null)[]) => setPaging({ scope, cursors: change(cursors) });
  const page = cursors.length - 1;
  const data = useQuery({ queryKey: ["morphise", "github", account, kind, state, text, cursors[page], refresh], queryFn: () => list({ kind, state, text, after: cursors[page]! }), enabled: criteria.githubKind !== "projects", retry: false });
  const result = data.data;
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center", padding: 16 }}>
      <Segmented<"pr" | "issue" | "projects"> t={t} label="GitHub items" value={criteria.githubKind} onChange={(githubKind) => update({ githubKind })} options={[{ value: "pr", label: "Pull requests", icon: "GitPullRequest" }, { value: "issue", label: "Issues", icon: "CircleDot" }, { value: "projects", label: "Projects", icon: "Columns3" }]} />
      <Segmented<"open" | "closed"> t={t} label="GitHub state" value={state} onChange={(githubState) => update({ githubState })} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} />
      <Text style={t.text.meta}>{result?.ok ? `${result.total} results involving you` : "Your GitHub account"}</Text>
      <IconButton t={t} icon="RefreshCw" label="Refresh GitHub" disabled={data.isFetching} onPress={() => void data.refetch()} />
    </View>
    {criteria.githubKind !== "projects" && data.isPending ? <Notice t={t}>Loading GitHub…</Notice> : data.error ? <Notice t={t}>{message(data.error)}</Notice> : result && !result.ok ? <Notice t={t}>{result.error}</Notice> : null}
    {criteria.githubKind === "projects" ? <ScrollView><TaskProjects t={t} text={text} action={action} /></ScrollView> : <><ScrollView contentContainerStyle={{ paddingHorizontal: 16 }}>
      {result?.ok && !result.items.length ? <Notice t={t}>No matching GitHub items.</Notice> : null}
      {result?.ok ? result.items.map((item) => <GithubRow key={item.url} item={item} t={t} action={action} />) : null}
    </ScrollView>
    <PageButtons t={t} page={page} busy={data.isFetching} previous={() => setCursors((all) => all.slice(0, -1))} next={result?.ok && result.next ? () => setCursors((all) => [...all, result.next]) : null} /></>}
  </View>;
}

function GithubRow({ item, t, action }: { item: GithubItem; t: Tokens; action(item: RemoteItem): void }) {
  const checkColor = item.checks === "success" ? t.c.statusSuccess : item.checks === "failure" || item.checks === "error" ? t.c.statusDanger : t.c.foregroundMuted;
  return <View><Pressable accessibilityRole="link" accessibilityLabel={`Open ${item.repo} ${item.kind === "pr" ? "pull request" : "issue"} ${item.number}: ${item.title}`} onPress={() => void openExternalUrl(item.url)} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ padding: 12, borderBottomWidth: 1, borderColor: t.c.border, gap: 6, backgroundColor: hovered || pressed ? t.c.surface1 : "transparent" })}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name={item.kind === "pr" ? item.draft ? "GitPullRequestDraft" : "GitPullRequest" : "CircleDot"} size={16} color={item.state === "OPEN" ? t.c.statusSuccess : t.c.foregroundMuted} /><Text style={[t.text.row, { flex: 1 }]} numberOfLines={2}>{item.title}</Text><Text style={t.text.meta}>{age(item.updatedAt)}</Text><Icon name="ArrowUpRight" size={13} color={t.c.foregroundMuted} /></View>
    <Text style={t.text.meta}>{item.repo} #{item.number} · {item.author}{item.draft ? " · Draft" : ""}</Text>
    {item.kind === "pr" ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}><Text style={[t.text.meta, { color: checkColor }]}>Checks: {item.checks}</Text><Text style={t.text.meta}>Merge: {item.mergeable?.toLowerCase() ?? "unknown"}</Text><Text style={t.text.meta}>Review: {item.review?.toLowerCase().replace(/_/g, " ") ?? "none"}</Text><Text style={t.text.meta}>Reviewers: {item.reviewers.join(", ") || "none requested"}</Text></View> : null}
    {item.labels.length ? <Text style={t.text.meta}>{item.labels.map((label) => label.name).join(" · ")}</Text> : null}
  </Pressable><View style={{ padding: 8 }}><Button t={t} variant="ghost" icon="Ellipsis" label={`Actions for ${item.repo} #${item.number}`} onPress={() => action({ service: "github", kind: item.kind, title: item.title, url: item.url, repo: item.repo, number: item.number, key: "" })} /></View></View>;
}

function JiraView({ text, t, refresh, settings, criteria, update, action, connectionIdentity }: { text: string; t: Tokens; refresh: number; settings(): void; criteria: TaskCriteria; update(value: Partial<TaskCriteria>): void; action(item: RemoteItem): void; connectionIdentity: string }) {
  const list = useRpc(jiraList);
  const status = useRpc(jiraStatus);
  const connection = useQuery({ queryKey: ["morphise", "jira", "connection"], queryFn: () => status({}), retry: false });
  const tab = criteria.jiraTab;
  const sprint = criteria.sprint;
  const scope = JSON.stringify([tab, sprint, text, refresh]);
  const [paging, setPaging] = useState<{ scope: string; cursors: (string | null)[] }>({ scope, cursors: [null] });
  const cursors = paging.scope === scope ? paging.cursors : [null];
  const setCursors = (change: (values: (string | null)[]) => (string | null)[]) => setPaging({ scope, cursors: change(cursors) });
  const page = cursors.length - 1;
  const data = useQuery({ queryKey: ["morphise", "jira", connectionIdentity, tab, sprint, text, cursors[page], refresh], queryFn: () => list({ tab, sprint, text, next: cursors[page]!, connection: connectionIdentity }), enabled: connection.data?.tokenSet === true && connectionIdentity !== "disconnected", retry: false });
  const result = data.data;
  const groups = new Map<string, JiraItem[]>();
  if (result?.ok) for (const item of result.items) groups.set(item.status, [...(groups.get(item.status) ?? []), item]);
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 16, alignItems: "center" }}>
      <Segmented<JiraTab> t={t} label="Jira items" value={tab} onChange={(jiraTab) => update({ jiraTab })} options={[{ value: "assigned", label: "Assigned" }, { value: "reported", label: "Reported" }, { value: "open", label: "All open" }, { value: "done", label: "Done" }]} />
      <Button t={t} checked={sprint} icon="Timer" label="Current sprint" onPress={() => update({ sprint: !sprint })} />
      <IconButton t={t} icon="RefreshCw" label="Refresh Jira" disabled={data.isFetching || !connection.data?.tokenSet} onPress={() => void data.refetch()} />
      <Button t={t} variant="ghost" icon="Plug" label="Connection" onPress={settings} />
    </View>
    {connection.isPending ? <Notice t={t}>Checking Jira connection…</Notice> : connection.error ? <Notice t={t}>{message(connection.error)}</Notice> : !connection.data?.tokenSet ? <View style={{ padding: 16, gap: 12 }}><Text style={t.text.body}>Connect Jira in Morphise Settings to see your tickets here.</Text><Button t={t} icon="Plug" label="Connect Jira" onPress={settings} /></View> : data.isPending ? <Notice t={t}>Loading Jira…</Notice> : data.error ? <Notice t={t}>{message(data.error)}</Notice> : result && !result.ok ? <Notice t={t}>{result.error}</Notice> : null}
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16 }}>
      {result?.ok && !result.items.length ? <Notice t={t}>No matching Jira tickets.</Notice> : null}
      {[...groups].map(([status, items]) => <View key={status} style={{ paddingBottom: 20 }}><Text style={[t.text.heading, { paddingVertical: 10 }]}>{status} · {items.length}</Text>{items.map((item) => <View key={item.key}><Pressable accessibilityRole="link" accessibilityLabel={`Open ${item.key}: ${item.summary}`} onPress={() => void openExternalUrl(item.url)} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ borderBottomWidth: 1, borderColor: t.c.border, padding: 12, gap: 6, backgroundColor: hovered ? t.c.surface1 : "transparent" })}><View style={{ flexDirection: "row", gap: 12 }}><Text style={t.text.meta}>{item.key}</Text><Text style={[t.text.row, { flex: 1 }]}>{item.summary}</Text><Text style={t.text.meta}>{age(item.updated)}</Text></View><Text style={t.text.meta}>{item.type ?? "Issue"} · {item.priority ?? "No priority"} · {item.assignee ?? "Unassigned"}</Text></Pressable><Button t={t} variant="ghost" icon="Ellipsis" label={`Actions for ${item.key}`} onPress={() => action({ service: "jira", kind: "jira", title: item.summary, url: item.url, repo: "", number: 0, key: item.key })} /></View>)}</View>)}
    </ScrollView>
    <PageButtons t={t} page={page} busy={data.isFetching} previous={() => setCursors((all) => all.slice(0, -1))} next={result?.ok && result.next ? () => setCursors((all) => [...all, result.next]) : null} />
  </View>;
}

function RemoteCreate({ source, t, close, created }: { source: "github" | "jira"; t: Tokens; close(): void; created(): void }) {
  const getRepos = useRpc(githubRepos), getProjects = useRpc(jiraProjects), getTypes = useRpc(jiraIssueTypes);
  const createGithubIssue = useRpc(githubCreate), createJiraTicket = useRpc(jiraCreate);
  const [repo, setRepo] = useState("");
  const [project, setProject] = useState("");
  const [typeId, setTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const pending = useRef(false);
  const toast = useToast();
  const repos = useQuery({ queryKey: ["morphise", "github", "repos"], queryFn: () => getRepos({}), enabled: source === "github", retry: false });
  const projects = useQuery({ queryKey: ["morphise", "jira", "projects"], queryFn: () => getProjects({}), enabled: source === "jira", retry: false });
  const types = useQuery({ queryKey: ["morphise", "jira", "types", project], queryFn: () => getTypes({ project }), enabled: source === "jira" && !!project, retry: false });
  useEffect(() => { setTypeId(""); }, [project]);
  const mutation = useMutation({ mutationFn: async () => {
    if (pending.current) throw new Error("Creation is already in progress");
    pending.current = true;
    try { return source === "github" ? await createGithubIssue({ repo, title, body }) : await createJiraTicket({ project, typeId, summary: title, description: body }); }
    finally { pending.current = false; }
  }, onSuccess: (result) => { if (result.ok) { toast.show("Created. New remote items may take a moment to appear in search."); created(); close(); } } });
  const lookupError = repos.error ?? projects.error ?? types.error;
  return <Modal open title={source === "github" ? "New GitHub issue" : "New Jira ticket"} icon={source === "github" ? "Github" : "PanelsTopLeft"} onOpenChange={(open) => { if (!open && !mutation.isPending) close(); }}><Modal.Content><PopoverHost><View style={{ gap: 14 }}>
    {source === "github" ? <><Field t={t} label="Repository (owner/name)" value={repo} onChangeText={setRepo} maxLength={140} />{repos.data?.ok && repos.data.repos.length ? <Select t={t} label="Recent repository" value={repo} onChange={setRepo} options={repos.data.repos.map((name) => ({ value: name, label: name }))} /> : null}{repos.data && !repos.data.ok ? <Text style={t.text.danger}>{repos.data.error}</Text> : null}</> : <>
      <Select t={t} label="Jira project" value={project} onChange={setProject} placeholder="Choose a project" options={projects.data?.ok ? projects.data.projects.map((item) => ({ value: item.key, label: `${item.key} · ${item.name}` })) : []} />
      <Select t={t} label="Issue type" value={typeId} onChange={setTypeId} placeholder={types.isFetching ? "Loading types…" : "Choose a type"} options={types.data?.ok ? types.data.types.map((item) => ({ value: item.id, label: item.name })) : []} />
      {projects.data && !projects.data.ok ? <Text style={t.text.danger}>{projects.data.error}</Text> : null}{types.data && !types.data.ok ? <Text style={t.text.danger}>{types.data.error}</Text> : null}
    </>}
    <Field t={t} autoFocus label="Title" value={title} onChangeText={setTitle} maxLength={255} />
    <Field t={t} multiline label="Description" value={body} onChangeText={setBody} maxLength={20000} />
    {lookupError ? <Text style={t.text.danger}>{message(lookupError)}</Text> : null}{mutation.error ? <Text style={t.text.danger}>{message(mutation.error)}</Text> : null}{mutation.data && !mutation.data.ok ? <Text style={t.text.danger}>{mutation.data.error}</Text> : null}
    <Text style={t.text.meta}>Creates a real {source === "github" ? "GitHub issue" : "Jira ticket"} using the selected daemon's connected account. If a request times out, check the service before submitting again.</Text>
    <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}><Button t={t} label="Cancel" disabled={mutation.isPending} onPress={close} /><Button t={t} variant="primary" label={mutation.isPending ? "Creating…" : "Create"} disabled={mutation.isPending || !title.trim() || (source === "github" ? !repo.trim() : !project || !typeId)} onPress={() => mutation.mutate()} /></View>
  </View></PopoverHost></Modal.Content></Modal>;
}

export function createTasksScreen(deps: SurfaceDeps, fallback: string | null = null) {
  return function TasksScreen({ theme, layout, params, navigation }: PluginScreenProps) {
    const t = useTokens(theme, layout.compact);
    const [criteria, setCriteria] = useState<TaskCriteria>(() => taskCriteriaSchema.parse({ source: "tasks" }));
    const source = criteria.source;
    const update = (patch: Partial<TaskCriteria>) => setCriteria((value) => ({ ...value, ...patch }));
    const setSource = (source: Source) => update({ source });
    const host = useValue(deps.taskHost);
    const getIdentity = useRpc(jiraConnectionIdentity);
    const getGithubIdentity = useRpc(githubIdentity);
    const githubAccount = useQuery({ queryKey: ["morphise", "github-identity", host], queryFn: () => getGithubIdentity({}), retry: false });
    const identity = useQuery({ queryKey: ["morphise", "jira-identity", host], queryFn: () => getIdentity({}), retry: false });
    const connection = identity.data?.identity ?? "disconnected";
    const views = useTaskViews(taskViewScope(host ?? "loading", source === "jira" ? connection : source === "github" ? githubAccount.data?.ok ? `github:${githubAccount.data.login}` : "github:unavailable" : "tasks"));
    const [item, setItem] = useState<RemoteItem | null>(null);
    const [itemConnection, setItemConnection] = useState("");
    const [operation, setOperation] = useState<"choose" | "workspace" | "remote">("choose");
    const chooseItem = (item: RemoteItem) => { setItem(item); setItemConnection(connection); setOperation("choose"); };
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");
    const [refresh, setRefresh] = useState(0);
    const [creating, setCreating] = useState<Source | "choose" | null>(null);
    const state = useValue(deps.tasks);
    const document = tasksOf(state);
    const stored = useSettings(workbenchSettings);
    const [dueStart] = useDeviceChoice(stored, "dueOpensOn");
    const [taskLink, setTaskLink] = useState<{ params: typeof params; task: string | null }>(() => ({ params, task: claimTaskLink(params, LINK_INSTANCE, usedLinks) }));
    useEffect(() => { const timer = setTimeout(() => setQuery(text), 300); return () => clearTimeout(timer); }, [text]);
    useEffect(() => { if (taskLink.params === params) return; if (tasksRoute(params, fallback) || params.task) setSource("tasks"); setTaskLink({ params, task: claimTaskLink(params, LINK_INSTANCE, usedLinks) }); }, [params]);
    const start = tasksRoute(params, fallback) ?? (params.due === "true" && dueStart === "today" ? "today" : "board");
    const openWorkspace = navigation ? (workspaceId: string) => navigation.openWorkspace({ workspaceId }) : null;
    return <View style={{ flex: 1, backgroundColor: t.c.surface0 }}><PopoverHost>
      <View style={{ flexDirection: "row", flexWrap: layout.compact ? "wrap" : "nowrap", gap: 10, alignItems: "center", padding: t.inset, borderBottomWidth: 1, borderColor: t.c.border }}>
        <Field t={t} grow icon="Search" value={text} onChangeText={setText} maxLength={200} placeholder={`Search ${source === "tasks" ? "tasks" : source === "github" ? "GitHub" : "Jira"}…`} accessibilityLabel="Search tasks and connected services" />
        <Segmented<Source> t={t} label="Task source" value={source} onChange={setSource} options={SOURCES.map((option) => ({ ...option, ...(option.value !== "tasks" ? { leading: <ServiceIcon service={option.value} color={source === option.value ? t.c.foreground : t.c.foregroundMuted} /> } : {}) }))} />
        <Button t={t} variant="primary" icon="Plus" label="New" onPress={() => setCreating("choose")} />
      </View>
      <SavedViews t={t} criteria={{ ...criteria, text }} views={views} apply={(value) => { setCriteria(value); setText(value.text); }} open={chooseItem} />
      {source === "tasks" ? taskLink.params !== params || (taskLink.task && state.event === null) ? <Notice t={t}>Loading task…</Notice> : <TasksBoard key={`${start}:${params.opened ?? ""}`} deps={deps} theme={theme} compact={layout.compact} workspaceId={null} initialTab={start} initialTask={taskLink.task} search={query} openChat={navigation ? (agentId) => navigation.openAgent({ agentId }) : null} openWorkspace={openWorkspace} /> : source === "github" ? <GithubView account={githubAccount.data?.ok ? githubAccount.data.login : "unavailable"} t={t} text={query} refresh={refresh} criteria={criteria} update={update} action={chooseItem} /> : <JiraView key={connection} connectionIdentity={connection} t={t} text={query} refresh={refresh} settings={() => deps.client.openSettings("connections")} criteria={criteria} update={update} action={chooseItem} />}
      {item && operation === "choose" ? <Modal open title="Remote item actions" icon="Ellipsis" onOpenChange={(value) => { if (!value) setItem(null); }}><Modal.Content><View style={{ gap: 10 }}><Text style={t.text.heading}>{item.title}</Text><Text style={t.text.meta}>{item.url}</Text><Button t={t} icon="ArrowUpRight" label="Open original" onPress={() => void openExternalUrl(item.url)} /><Button t={t} icon="Star" label={views.favourites.some((value) => value.url === item.url) ? "Remove favourite" : "Add favourite"} onPress={() => void views.toggle(item)} /><Button t={t} icon="FolderPlus" label="Create workspace" onPress={() => setOperation("workspace")} />{item.kind === "pr" || item.service === "jira" ? <Button t={t} icon={item.kind === "pr" ? "GitMerge" : "Pencil"} label={item.kind === "pr" ? "Review merge" : "Edit ticket / change status"} disabled={item.service === "jira" && connection === "disconnected"} onPress={() => setOperation("remote")} /> : null}</View></Modal.Content></Modal> : null}
      {item && operation === "workspace" ? <TaskWorkspace item={item} deps={deps} t={t} close={() => setItem(null)} open={(workspaceId) => { setItem(null); openWorkspace?.(workspaceId); }} /> : null}
      {item && operation === "remote" ? <RemoteAction item={item} connection={itemConnection} t={t} close={() => setItem(null)} changed={() => setRefresh((value) => value + 1)} /> : null}
      {creating === "choose" ? <Modal open title="Create new" icon="Plus" onOpenChange={(open) => { if (!open) setCreating(null); }}><Modal.Content><View style={{ gap: 10 }}><Text style={t.text.meta}>Choose where to create the item.</Text>{SOURCES.map((option) => <Button key={option.value} t={t} icon={option.icon} label={option.value === "tasks" ? "Task" : option.value === "github" ? "GitHub issue" : "Jira ticket"} onPress={() => setCreating(option.value)} />)}</View></Modal.Content></Modal> : null}
      {creating === "tasks" ? <CardEditor deps={deps} target={{ kind: "new", column: firstOpenColumn(document).id, workspaceId: null }} theme={theme} compact={layout.compact} openWorkspace={openWorkspace} onClose={() => setCreating(null)} /> : creating === "github" || creating === "jira" ? <RemoteCreate source={creating} t={t} close={() => setCreating(null)} created={() => { setSource(creating); setRefresh((value) => value + 1); }} /> : null}
    </PopoverHost></View>;
  };
}

export function createTasksSidebarItem(deps: SurfaceDeps) {
  return function TasksSidebarItem({ currentScreen, openScreen, theme }: PluginSidebarItemProps) {
    const document = tasksOf(useValue(deps.tasks));
    const now = useReminderClock(document.tasks.flatMap((task) => task.reminder ? [task.reminder] : []), true);
    const due = dueCount(document, now);
    return <SidebarRow icon="ListTodo" label="Tasks" active={currentScreen?.screenId === TASKS_SCREEN_ID || currentScreen?.screenId === "tasks"} onPress={() => openScreen({ screenId: TASKS_SCREEN_ID })} trailing={due ? <Text testID="tasks-state-count" style={{ color: theme.colors.foregroundMuted, fontSize: 12, paddingRight: 8 }}>{due}</Text> : null} />;
  };
}
