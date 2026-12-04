import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { openExternalUrl, useRpc, useSettings } from "@getpaseo/plugin/client";
import { Modal, SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { RemoteListRow, ListHeading, type ListStatus } from "./task-list";
import { TaskProjects } from "./task-projects";
import { RemoteAction } from "./task-remote-actions";
import { TaskWorkspace } from "./task-workspace";
import { taskCriteriaSchema, type TaskCriteria, type RemoteItem } from "../shared/task-views";
import { applyStyleSheet } from "./web";

import { checkedRemotePage, uniqueRemoteItems } from "../shared/remote-pages";
import { RemoteDetail, type DetailSection, type RemoteSelection } from "./task-detail";
import { openSettingsPage } from "./settings-navigation";

type Source = "tasks" | "github" | "jira";
const usedLinks = new Set<string>();
const SOURCES = [{ value: "tasks" as const, label: "Tasks", icon: "ListTodo" }, { value: "github" as const, label: "GitHub", icon: "Github" }, { value: "jira" as const, label: "Jira", icon: "PanelsTopLeft" }];
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
const age = (value: string) => { const ms = Date.parse(value); return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "Unknown"; };

function Notice({ t, children }: { t: Tokens; children: string }) {
  return <Text accessibilityRole="alert" style={[t.text.meta, { padding: 16 }]}>{children}</Text>;
}

function LoadMore({ t, count, total, next, busy, error }: { t: Tokens; count: number; total?: number; next: (() => void) | null; busy: boolean; error?: string }) {
  return <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: t.c.border }}>
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <Text style={t.text.meta}>{count}{total === undefined ? "" : ` of ${total}`} loaded{!next && !busy && !error ? " · All matching results loaded" : ""}</Text>
      {next ? <Button t={t} variant="ghost" size="sm" label={busy ? "Loading more…" : error ? "Retry loading more" : "Load more"} icon="ChevronDown" disabled={busy} onPress={next} /> : null}
    </View>
  </View>;
}

function GithubView({ text, t, refresh, criteria, update, action, account, host }: { text: string; t: Tokens; refresh: number; criteria: TaskCriteria; update(value: Partial<TaskCriteria>): void; action(item: RemoteSelection, section?: DetailSection): void; account: string; host: string | null }) {
  const list = useRpc(githubList);
  const cache = useQueryClient();
  const kind = criteria.githubKind === "projects" ? "pr" : criteria.githubKind;
  const state = criteria.githubState;
  const [generation, setGeneration] = useState(0);
  const queryKey = ["morphise", "github", host, generation, account, kind, state, text, refresh];
  const data = useInfiniteQuery({ queryKey, initialPageParam: null as string | null, queryFn: async ({ pageParam }) => checkedRemotePage(await list({ kind, state, text, after: pageParam }), pageParam, cache.getQueryData<{ pageParams: (string | null)[] }>(queryKey)?.pageParams ?? []), getNextPageParam: (last, _pages, _param, params) => last.next !== null && !params.includes(last.next) ? last.next : undefined, enabled: !!host && account !== "unavailable" && criteria.githubKind !== "projects", refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: Infinity, retry: false });
  const items = uniqueRemoteItems(data.data?.pages ?? [], (item) => item.url);
  const result = data.data?.pages[0];
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, minHeight: 52, borderBottomWidth: 1, borderColor: t.c.border }}>
      <Segmented<"pr" | "issue" | "projects"> t={t} label="GitHub items" value={criteria.githubKind} onChange={(githubKind) => update({ githubKind })} options={[{ value: "pr", label: "Pull requests", icon: "GitPullRequest" }, { value: "issue", label: "Issues", icon: "CircleDot" }, { value: "projects", label: "Projects", icon: "Columns3" }]} />
      {criteria.githubKind !== "projects" ? <Segmented<"open" | "closed"> t={t} label="GitHub state" value={state} onChange={(githubState) => update({ githubState })} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} /> : null}
      <View style={{ flex: 1 }} />
      {criteria.githubKind !== "projects" ? <Text style={t.text.meta}>{result?.ok ? `${result.total} ${kind === "pr" ? "pull requests" : "issues"}` : ""}</Text> : null}
      {criteria.githubKind !== "projects" ? <IconButton t={t} icon="RefreshCw" label="Refresh GitHub" disabled={data.isFetching} onPress={() => setGeneration((value) => value + 1)} /> : null}
    </View>
    {criteria.githubKind !== "projects" && data.isPending ? <Notice t={t}>Loading GitHub…</Notice> : data.error && !data.data ? <Notice t={t}>{message(data.error)}</Notice> : null}
    {criteria.githubKind === "projects" ? <ScrollView><TaskProjects key={`${host}:${account}`} scope={`${host}:${account}`} t={t} text={text} action={action} /></ScrollView> : <><ScrollView contentContainerStyle={{ paddingHorizontal: 16 }}>
      {result && !items.length ? <Notice t={t}>No matching GitHub items.</Notice> : null}
      {result ? items.map((item) => <GithubRow key={item.url} item={item} t={t} action={action} />) : null}
    </ScrollView>
    <LoadMore t={t} count={items.length} total={result?.total} busy={data.isFetching} error={data.isFetchNextPageError ? message(data.error) : undefined} next={data.hasNextPage ? () => { if (!data.isFetching) void data.fetchNextPage({ cancelRefetch: false }); } : null} /></>}
  </View>;
}

function GithubRow({ item, t, action }: { item: GithubItem; t: Tokens; action(item: RemoteSelection, section?: DetailSection): void }) {
  const selected: RemoteSelection = { service: "github", kind: item.kind, title: item.title, url: item.url, repo: item.repo, number: item.number, key: "", github: item };
  const statuses: ListStatus[] = item.kind === "pr" ? [
    { label: item.checks === "success" ? "Checks passed" : item.checks === "failure" || item.checks === "error" ? "Checks failed" : item.checks === "pending" ? "Checks running" : "No checks", icon: item.checks === "success" ? "CircleCheck" : item.checks === "failure" || item.checks === "error" ? "CircleX" : "CircleDashed", color: item.checks === "success" ? t.c.statusSuccess : item.checks === "failure" || item.checks === "error" ? t.c.statusDanger : undefined },
    { label: item.review === "APPROVED" ? "Approved" : item.review === "CHANGES_REQUESTED" ? "Changes requested" : item.review === "REVIEW_REQUIRED" ? "Review required" : item.reviewers.length ? item.reviewers.join(", ") : "No review", icon: "UserRoundCheck", color: item.review === "APPROVED" ? t.c.statusSuccess : item.review === "CHANGES_REQUESTED" ? t.c.statusWarning : undefined },
    { label: item.mergeable === "CONFLICTING" ? "Conflicts" : item.mergeable === "MERGEABLE" ? "Mergeable" : "Not checked", icon: item.mergeable === "CONFLICTING" ? "GitPullRequestClosed" : "GitMerge", color: item.mergeable === "CONFLICTING" ? t.c.statusWarning : undefined },
  ] : [];
  return <RemoteListRow service="github" t={t} testID={`remote-row-github-${item.repo}-${item.number}`} title={item.title} subtitle={`${item.repo} #${item.number} · ${item.author}${item.draft ? " · Draft" : ""}${item.labels.length ? ` · ${item.labels.map((value) => value.name).join(", ")}` : ""}`} url={item.url} open={() => action(selected)} spoken={`Open ${item.repo} ${item.kind === "pr" ? "pull request" : "issue"} ${item.number}: ${item.title}`} icon={item.kind === "pr" ? item.draft ? "GitPullRequestDraft" : "GitPullRequest" : "CircleDot"} color={item.state === "OPEN" ? t.c.statusSuccess : t.c.foregroundMuted} statuses={statuses} updated={age(item.updatedAt)} action={{ label: `Actions for ${item.repo} #${item.number}`, run: () => action(selected, "actions") }} />;
}

function JiraView({ text, t, refresh, settings, criteria, update, action, connectionIdentity, host }: { text: string; t: Tokens; refresh: number; settings(): void; criteria: TaskCriteria; update(value: Partial<TaskCriteria>): void; action(item: RemoteSelection, section?: DetailSection): void; connectionIdentity: string; host: string | null }) {
  const list = useRpc(jiraList);
  const cache = useQueryClient();
  const status = useRpc(jiraStatus);
  const connection = useQuery({ queryKey: ["morphise", "jira", "connection", host], queryFn: () => status({}), retry: false });
  const tab = criteria.jiraTab;
  const sprint = criteria.sprint;
  const [generation, setGeneration] = useState(0);
  const queryKey = ["morphise", "jira", host, generation, connectionIdentity, tab, sprint, text, refresh];
  const data = useInfiniteQuery({ queryKey, initialPageParam: null as string | null, queryFn: async ({ pageParam }) => checkedRemotePage(await list({ tab, sprint, text, next: pageParam, connection: connectionIdentity }), pageParam, cache.getQueryData<{ pageParams: (string | null)[] }>(queryKey)?.pageParams ?? []), getNextPageParam: (last, _pages, _param, params) => last.next !== null && !params.includes(last.next) ? last.next : undefined, enabled: !!host && connection.data?.tokenSet === true && connectionIdentity !== "disconnected", refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: Infinity, retry: false });
  const items = uniqueRemoteItems(data.data?.pages ?? [], (item) => item.key);
  const result = data.data?.pages[0];
  const groups = new Map<string, JiraItem[]>();
  if (result) for (const item of items) groups.set(item.status, [...(groups.get(item.status) ?? []), item]);
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 16, paddingVertical: 10, alignItems: "center", minHeight: 52, borderBottomWidth: 1, borderColor: t.c.border }}>
      <Segmented<JiraTab> t={t} label="Jira items" value={tab} onChange={(jiraTab) => update({ jiraTab })} options={[{ value: "assigned", label: "Assigned" }, { value: "reported", label: "Reported" }, { value: "open", label: "All open" }, { value: "done", label: "Done" }]} />
      <Button t={t} checked={sprint} icon="Timer" label="Current sprint" onPress={() => update({ sprint: !sprint })} />
      <View style={{ flex: 1 }} />
      <IconButton t={t} icon="RefreshCw" label="Refresh Jira" disabled={data.isFetching || !connection.data?.tokenSet} onPress={() => setGeneration((value) => value + 1)} />
      <IconButton t={t} icon="Plug" label="Jira connection settings" onPress={settings} />
    </View>
    {connection.isPending ? <Notice t={t}>Checking Jira connection…</Notice> : connection.error ? <Notice t={t}>{message(connection.error)}</Notice> : !connection.data?.tokenSet ? <View style={{ padding: 16, gap: 12 }}><Text style={t.text.body}>Connect Jira in Morphise Settings to see your tickets here.</Text><Button t={t} icon="Plug" label="Connect Jira" onPress={settings} /></View> : data.isPending ? <Notice t={t}>Loading Jira…</Notice> : data.error && !data.data ? <Notice t={t}>{message(data.error)}</Notice> : null}
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16 }}>
      {result && !items.length ? <Notice t={t}>No matching Jira tickets.</Notice> : null}
      {[...groups].map(([status, items]) => <View key={status} style={{ paddingBottom: 8 }}><ListHeading t={t}>{status} · {items.length}</ListHeading>{items.map((item) => { const selected: RemoteSelection = { service: "jira", kind: "jira", title: item.summary, url: item.url, repo: "", number: 0, key: item.key, jira: item }; return <RemoteListRow service="jira" key={item.key} t={t} title={item.summary} subtitle={`${item.key} · ${item.type ?? "Issue"}`} url={item.url} open={() => action(selected)} spoken={`Open ${item.key}: ${item.summary}`} icon={item.category === "done" ? "CircleCheck" : item.category === "indeterminate" ? "CircleDot" : "CircleDashed"} color={item.category === "done" ? t.c.statusSuccess : item.category === "indeterminate" ? t.c.accent : t.c.foregroundMuted} statuses={[{ label: item.priority ?? "No priority", icon: "Flag", color: /critical|highest|blocker/i.test(item.priority ?? "") ? t.c.statusDanger : undefined }, { label: item.assignee ?? "Unassigned", icon: "UserRound" }]} updated={age(item.updated)} action={{ label: `Actions for ${item.key}`, run: () => action(selected, "actions") }} />; })}</View>)}
    </ScrollView>
    <LoadMore t={t} count={items.length} busy={data.isFetching} error={data.isFetchNextPageError ? message(data.error) : undefined} next={data.hasNextPage ? () => { if (!data.isFetching) void data.fetchNextPage({ cancelRefetch: false }); } : null} />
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
  return <Modal open title={source === "github" ? "New GitHub issue" : "New Jira ticket"} icon={<ServiceIcon service={source} color={t.c.foreground} size={20} />} onOpenChange={(open) => { if (!open && !mutation.isPending) close(); }}><Modal.Content><PopoverHost><View style={{ gap: 14 }}>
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
    const [width, setWidth] = useState(0);
    const narrow = layout.compact || width > 0 && width < 680;
    useEffect(() => applyStyleSheet(`
      [data-testid="tasks-screen"] :is(button, [role="button"], [role="radio"], [role="link"]):focus:not(:focus-visible) { outline: none !important; }
      [data-testid="tasks-screen"] :is(button, [role="button"], [role="radio"], [role="link"]):focus-visible { outline: 2px solid var(--colors-accent, ${theme.colors.accent}); outline-offset: -2px; }
    `), [theme.colors.accent]);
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
    const [item, setItem] = useState<RemoteSelection | null>(null);
    const [detailSection, setDetailSection] = useState<DetailSection>("overview");
    const scope = JSON.stringify([host, githubAccount.data?.ok ? githubAccount.data.login : "unavailable", connection]);
    const [itemScope, setItemScope] = useState("");
    const [itemConnection, setItemConnection] = useState("");
    const [operation, setOperation] = useState<"choose" | "workspace" | "remote">("choose");
    const chooseItem = (item: RemoteSelection, section: DetailSection = "overview") => {
      setItem(item); setItemConnection(connection); setItemScope(scope); setDetailSection(section); setOperation("choose");
    };
    useEffect(() => { setItem(null); }, [scope]);
    const selected = itemScope === scope ? item : null;
    const backToDetails = () => { setDetailSection("actions"); setOperation("choose"); };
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
    return <View testID="tasks-screen" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: t.c.surface0 }}><PopoverHost>
      <View style={{ gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: t.c.border, flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center" }}>
        <View style={{ ...(narrow ? {} : { flex: 1 }), minWidth: 0 }}><Field t={t} icon="Search" value={text} onChangeText={setText} maxLength={200} placeholder={`Search ${source === "tasks" ? "tasks" : source === "github" ? "GitHub" : "Jira"}…`} accessibilityLabel="Search tasks and connected services" /></View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexShrink: 0 }}>
          <Segmented<Source> t={t} label="Task source" value={source} onChange={setSource} options={SOURCES.map((option) => ({ ...option, ...(option.value !== "tasks" ? { leading: <ServiceIcon service={option.value} color={source === option.value ? t.c.foreground : t.c.foregroundMuted} /> } : {}) }))} />
          <Button t={t} variant="primary" icon="Plus" label="New" onPress={() => setCreating("choose")} />
        </View>
      </View>
      {source === "tasks" ? taskLink.params !== params || (taskLink.task && state.event === null) ? <Notice t={t}>Loading task…</Notice> : <TasksBoard key={`${start}:${params.opened ?? ""}`} deps={deps} theme={theme} compact={layout.compact} workspaceId={null} initialTab={start} initialTask={taskLink.task} search={query} openChat={navigation ? (agentId) => navigation.openAgent({ agentId }) : null} openWorkspace={openWorkspace} /> : source === "github" ? <GithubView host={host} account={githubAccount.data?.ok ? githubAccount.data.login : "unavailable"} t={t} text={query} refresh={refresh} criteria={criteria} update={update} action={chooseItem} /> : <JiraView host={host} key={`${host}:${connection}`} connectionIdentity={connection} t={t} text={query} refresh={refresh} settings={() => openSettingsPage(deps.client, "connections")} criteria={criteria} update={update} action={chooseItem} />}
      {selected && operation === "choose" ? <RemoteDetail key={`${itemScope}:${selected.url}`} item={selected} section={detailSection} deps={deps} t={t} theme={theme} scope={scope} account={githubAccount.data?.ok ? githubAccount.data.login : "unavailable"} connection={itemConnection} close={() => setItem(null)} workspace={() => setOperation("workspace")} remote={() => setOperation("remote")} /> : null}
      {selected && operation === "workspace" ? <TaskWorkspace item={selected} deps={deps} t={t} back={backToDetails} close={() => setItem(null)} open={(workspaceId) => { setItem(null); openWorkspace?.(workspaceId); }} /> : null}
      {selected && operation === "remote" ? <RemoteAction item={selected} connection={itemConnection} t={t} back={backToDetails} close={() => setItem(null)} changed={() => setRefresh((value) => value + 1)} /> : null}
      {creating === "choose" ? <Modal open title="Create new" icon={<Icon name="Plus" size={20} color={t.c.foreground} />} onOpenChange={(open) => { if (!open) setCreating(null); }}><Modal.Content><View style={{ gap: 10 }}><Text style={t.text.meta}>Choose where to create the item.</Text>{SOURCES.map((option) => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.value === "tasks" ? "Task" : option.value === "github" ? "GitHub issue" : "Jira ticket"} onPress={() => setCreating(option.value)} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: t.radius.control, borderWidth: 1, borderColor: t.c.border, backgroundColor: pressed ? t.c.surface2 : t.c.surface1 })}><View style={{ width: 20, alignItems: "center", justifyContent: "center" }}>{option.value === "tasks" ? <Icon name="ListTodo" size={18} color={t.c.foreground} /> : <ServiceIcon service={option.value} size={18} color={t.c.foreground} />}</View><Text style={t.text.body}>{option.value === "tasks" ? "Task" : option.value === "github" ? "GitHub issue" : "Jira ticket"}</Text><Icon name="ChevronRight" size={14} color={t.c.foregroundMuted} /></Pressable>)}</View></Modal.Content></Modal> : null}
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
