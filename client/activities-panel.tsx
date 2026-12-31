// Activities: the whole chat beside it. What it is for, what needs you, what happens now, its steps, pull requests, failed
// commands, text to paste, the project's artifacts, every turn, where it started and its members. A swarm the chat
// proposed is reviewed and started here.
import { openExternalUrl, type PluginAgentPanelProps, type PluginClientContext, type PluginWorkspacePanelProps, useAgent, useSettings, useSubscription, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { startTitle, titleStatus } from "../shared/agent-titles";
import { type ActivityCard, activityCardSettings, cardOrder } from "../shared/activities-cards";
import { briefChanges, briefDismiss, briefRead, briefRebuild, briefReply, briefTrashFile, chatHeading, stepsAreCurrent, type Brief, type BriefState, type BriefView, type Member } from "../shared/chat-brief";
import { readSteps } from "../shared/steps";
import { readStepsSupport, type StepsSupport } from "../shared/step-publication";
import { briefPills } from "../shared/brief-pills";
import { PR_STATUS_AGE_MS, prStages, prStanding, type PrStage } from "../shared/pr-stages";
import { overlaps, swarmDiscard, swarmFinish, swarmRead, swarmStart, swarmStartBoard, type Swarm } from "../shared/swarm";
import { stillOpen } from "../shared/workspace-pr";
import { commandTitle } from "../shared/command-title";
import { plainLine } from "../shared/markdown-text";
import { hideSecrets } from "../shared/secret-text";
import { Button, Icon, IconButton, useTokens, type Tokens } from "./ui/kit";
import { CardList, CardScroller } from "./activities-cards";
import { CleanUp } from "./activities-clean-up";
import { formatElapsed } from "../shared/time-text";
import { ACTIVITIES_TEXT_STEP, CardButton, Excerpt, FirstLine, Group, GroupSummary, ICON, indent, RichText, Row, RowEnd, Section, surface, TextButton } from "./activities-parts";
import { FoldArrow, ActivitiesLook, Fill, Reveal, RunningMark, StateMark, StepMark, useCardHue } from "./activities-look";
import { WithArtifacts } from "./activities-artifacts";
import { StatsCard } from "./activities-stats";
import { useDeviceValue } from "./device-choices";
import { ago, History } from "./activities-history";
import { ChangedFiles, TimelineCard } from "./activities-insights";
import { callHistory, providerCall, recentCalls, type ProviderCall, currentActivity, type CurrentActivity, activitiesChat, activitiesCount, latestActivity, shownPrs, shownSteps, STEPS_SHOWN } from "./activities-target";
import { GoalWorkPanel } from "./team/GoalWork";
import { GOAL_KEY } from "../shared/team/goal";
import { revealQuestionSource } from "./polish/web/question-source";

// A little longer than a status is good for, so each read finds it due.
const PR_REFRESH_MS = PR_STATUS_AGE_MS + 10_000;
// How many of the chat's latest messages are read to find the tool call under way.
const ACTION_TAIL = 100;
// How often a title being written is asked for, and for how long.
const NAME_POLL_MS = 1500, NAME_POLLS = 120;

export const STATE_LABEL: Record<BriefState, string> = { working: "Working", waiting: "Waiting on you", failed: "Failed", done: "Done", idle: "Not started" };

/** Cards that a setting can leave out: the project's artifacts, and the chat's session stats. */
export interface OptionalCards {
  artifacts?: boolean;
  stats?: boolean;
  team?: {
    subscribe(listener: () => void): () => void;
    read(id: string): Pick<import("../shared/team/contracts").SwarmStatusSummary, "hasSwarm" | "title" | "activeCount" | "waitingCount" | "state"> | null;
    open(client: PluginClientContext, target: { workspaceId: string; agentId: string }): void;
  };
}
const noTeamSubscription = () => () => {};

export function createActivitiesPanel(client: PluginClientContext, { artifacts = false, stats = false, team }: OptionalCards = {}) {
  function Body({ agentId, theme, layout, navigation, tab, workspaceId, host }: { agentId: string } & Pick<PluginAgentPanelProps, "theme" | "layout" | "navigation" | "tab" | "workspaceId" | "host">) {
    const goalDriven = useAgent(agentId, agent => typeof agent.metadata?.[GOAL_KEY] === "string");
    const t = useTokens(theme, layout.compact, ACTIVITIES_TEXT_STEP);
    const toast = useToast();
    const [view, setView] = useState<BriefView | null>(null);
    const [stepSupport, setStepSupport] = useState<StepsSupport | null>(null);
    const teamStatus = useSyncExternalStore(team?.subscribe ?? noTeamSubscription, () => team?.read(agentId) ?? null);
    const [swarm, setSwarm] = useState<Swarm | null>(null);
    const [swarmError, setSwarmError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [naming, setNaming] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const [calls, setCalls] = useState<ProviderCall[]>([]);
    const [action, setAction] = useState<CurrentActivity | null>(null);
    const [headerOpen, setHeaderOpen] = useState(false);
    useEffect(() => { setHeaderOpen(false); }, [view?.brief?.latestRequestId, view?.brief?.state, view?.brief?.title, action]);
    const [scrolled, setScrolled] = useState(false);
    const [arranging, setArranging] = useState(false);
    const [savedOrder, saveOrder, orderLoading, orderError] = useDeviceValue(useSettings(activityCardSettings), "order", []);
    const order = useMemo(() => cardOrder(savedOrder), [savedOrder]);
    const generation = useRef(0);
    const load = useCallback(async () => {
      const mine = ++generation.current;
      try {
        const [next, nextSwarm, support] = await Promise.all([client.rpc(briefRead, { agentId }), client.rpc(swarmRead, { leadId: agentId }).catch((cause: unknown) => new Error(cause instanceof Error ? cause.message : String(cause))), client.rpc(readStepsSupport, { agentId }).catch(() => ({ status: "unknown" as const, reason: "Steps support could not be checked." }))]);
        if (mine !== generation.current) return;
        setView(next); setStepSupport(support); setSwarmError(nextSwarm instanceof Error ? nextSwarm.message : null); setSwarm(nextSwarm instanceof Error ? null : nextSwarm); setError(null);
      } catch (cause) { if (mine === generation.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    }, [agentId]);
    useEffect(() => { void load(); }, [load]);
    const watch = useSubscription(briefChanges, { agentId }, () => void load());
    useEffect(() => { if (watch.status === "live") void load(); }, [watch.status, load]);
    // The running turn's latest tool call is shown as it comes. A new prompt, plan or failed command rebuilds the brief (at most every 3 seconds); the helper's fields wait for the turn's end.
    useEffect(() => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const handle = client.paseo.agents.ref(agentId) as unknown as { timeline?: { subscribe(handler: (update: unknown) => void): () => void; refetch(options: { direction: "tail"; limit: number }): Promise<{ entries: readonly { item: unknown }[] }> } };
      if (!handle.timeline?.subscribe) return;
      let activityRevision = 0, closed = false;
      const readActivity = () => {
        const revision = activityRevision;
        void handle.timeline!.refetch({ direction: "tail", limit: ACTION_TAIL }).then((page) => {
          if (closed) return;
          if (revision === activityRevision) setAction(latestActivity(page.entries));
          const history = page.entries.map(entry => providerCall(entry.item)).filter((call): call is ProviderCall => !!call);
          if (history.length) setCalls(live => recentCalls(history, live));
        }, () => undefined);
      };
      const unsubscribe = handle.timeline.subscribe((update) => {
        const event = (update as { event?: { type?: string; item?: { type?: string; status?: string } } })?.event;
        if (event?.type === "replacement" || event?.type === "rewind" || event?.type === "subscription_restored") {
          activityRevision++;
          setHeaderOpen(false);
          setAction(null);
          readActivity();
          if (timer) { clearTimeout(timer); timer = null; }
          const mine = ++generation.current;
          void client.rpc(briefRebuild, { agentId, reset: true }).then(next => { if (!closed && mine === generation.current) { setView(next); setError(null); } }, cause => { if (!closed && mine === generation.current) setError(cause instanceof Error ? cause.message : String(cause)); });
          return;
        }
        if (event?.type !== "timeline") return;
        if (event.item?.type === "user_message" || event.item?.type === "tool_call") activityRevision++;
        if (event.item?.type === "user_message") { setAction(null); setHeaderOpen(false); }
        const call = providerCall(event.item);
        if (call) setCalls(previous => recentCalls(previous, [call]));
        if (event.item?.type === "tool_call") setAction(currentActivity(event.item));
        if (!(readSteps(event.item) !== null || event.item?.type === "user_message" || (event.item?.type === "tool_call" && event.item.status === "failed"))) return;
        timer ??= setTimeout(() => { timer = null; const mine = ++generation.current; void client.rpc(briefRebuild, { agentId }).then((next) => { if (!closed && mine === generation.current) { setView(next); setError(null); } }, cause => { if (!closed && mine === generation.current) setError(cause instanceof Error ? cause.message : String(cause)); }); }, 3000);
      });
      // What was already under way when the panel opened, unless something newer has come since.
      readActivity();
      return () => { closed = true; if (timer) clearTimeout(timer); unsubscribe(); };
    }, [agentId]);
    useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
    // Reading an open pull request also asks for its stage again, so an open panel follows it to its merge.
    const openPrs = !!view?.brief?.prs.some((pr) => !pr.status || stillOpen(pr.status));
    useEffect(() => { if (!openPrs) return; const timer = setInterval(() => void load(), PR_REFRESH_MS); return () => clearInterval(timer); }, [openPrs, load]);
    // The tab's count: things that need the person here (prompts, questions, members waiting on them).
    const asks = activitiesCount(view);
    const setTitle = tab?.setTitle;
    useEffect(() => { setTitle?.(asks ? `Activities · ${asks}` : null); }, [asks, setTitle]);

    const act = async (key: string, run: () => Promise<unknown>, done?: string) => {
      if (busy) return;
      setBusy(key);
      try { const said = await run(); const text = done ?? (typeof said === "string" ? said : null); if (text) toast.show(text); }
      catch (cause) { toast.error(cause instanceof Error ? cause.message : String(cause)); }
      // A failed action can have done part of its work, so the panel reads again either way.
      finally { await load(); setBusy(null); }
    };
    const send = (text: string) => act(`send:${text}`, () => client.paseo.agents.ref(agentId).send(text), "Sent to the chat");
    const dismissAll = async (itemIds: readonly string[]) => { for (const itemId of itemIds) await client.rpc(briefDismiss, { agentId, itemId }); };
    const dismiss = (...itemIds: string[]) => act(`dismiss:${itemIds.join()}`, () => dismissAll(itemIds));
    // An answered question goes at once; one whose answer could not be sent stays.
    const answer = (text: string, ...itemIds: string[]) => act("answer", async () => { await client.paseo.agents.ref(agentId).send(text); await dismissAll(itemIds); }, "Sent to the chat");
    // Writing a name takes a while, and nothing else has to wait for it.
    const nameChat = async () => {
      if (naming) return;
      setNaming(true);
      try { toast.show(`Named "${await newName()}"`); }
      catch (cause) { toast.error(cause instanceof Error ? cause.message : String(cause)); }
      finally { await load(); setNaming(false); }
    };
    const newName = async () => {
      const { jobId } = await client.rpc(startTitle, { agentId });
      for (let polls = 0; polls < NAME_POLLS; polls++) {
        await new Promise((resolve) => setTimeout(resolve, NAME_POLL_MS));
        const job = await client.rpc(titleStatus, { jobId });
        if (job.state === "failed") throw new Error(`The chat could not be named: ${job.error}`);
        if (job.state === "done") return job.title;
      }
      throw new Error("Naming the chat is taking long. The name shows here if it still arrives.");
    };

    const readReply = async (at: string) => (await client.rpc(briefReply, { agentId, at })).reply;
    const openAnswerChat = navigation ? async (messageId: string | null) => {
      navigation.openAgent({ agentId });
      if (!messageId) return;
      const chatLayout = client.workspaceLayout(workspaceId);
      const revealed = await revealQuestionSource(messageId, () => {
        const state = chatLayout.get();
        const selected = state.tabs.find((tab) => tab.id === state.focusedTabId);
        return selected?.panelId === "paseo/agent" && selected.params.agentId === agentId ? selected.paneId ?? "" : null;
      });
      if (!revealed) toast.show("Chat opened. The original question could not be located.");
    } : undefined;

    const content = (artifactsCard: ReactNode) => {
      if (error && !view) return <View style={{ padding: t.inset, gap: t.space.sm }}><Text accessibilityRole="alert" style={t.text.danger}>Activities could not load: {error}</Text><Button t={t} icon="RotateCw" label="Try again" onPress={() => void load()} /></View>;
      if (!view || orderLoading) return <View style={{ padding: t.inset }}><Text style={t.text.meta}>Loading…</Text></View>;
      const brief = view.brief;
      const members = view.members.filter(member => !swarm?.members.some(part => part.agentId === member.agentId));
      const board = team && teamStatus?.hasSwarm ? teamStatus : null;
      const split = swarm?.status === "running" || swarm?.status === "stopped";
      const proposed = swarm?.status === "proposed";
      const history = calls.length ? callHistory(calls) : null;
      const needs = view.members.filter(member => member.needsYou).length;
      const alerts = [needs ? `${needs} need${needs === 1 ? "s" : ""} input` : null, history?.failed ? `${history.failed} call${history.failed === 1 ? "" : "s"} failed` : null].filter(Boolean).join(" · ");
      const work = swarmError ? <Text accessibilityRole="alert" style={t.text.danger}>{swarmError}</Text> : swarm && swarm.status !== "discarded" ? <SwarmBlock live={view.members} t={t} swarm={swarm} busy={busy}
          onBoard={team && (!teamStatus?.hasSwarm || teamStatus.state === "stopped") ? () => act("swarm:board", async () => {
            await client.rpc(swarmStartBoard, swarm);
            team.open(client, { workspaceId, agentId });
          }, "Swarm started") : undefined}
          onStart={() => act("swarm:start", () => client.rpc(swarmStart, { leadId: agentId, ownWorktrees: false }), "Swarm started")}
          onDiscard={() => act("swarm:discard", () => client.rpc(swarmDiscard, { leadId: agentId }), "Split discarded")}
          onFinish={() => act("swarm:finish", () => client.rpc(swarmFinish, { leadId: agentId }), "Sent what has come in")}
          openAgent={navigation ? (id) => navigation.openAgent({ agentId: id }) : undefined} /> : null;
      const title = board || split ? "Swarm" : "Linked chats";
      const details = <>
        {board && team ? <Row t={t} label="Open board" onPress={() => team.open(client, { workspaceId, agentId })}>
          <View style={{ flex: 1, minWidth: 0, gap: t.space.xs }}>
            <RichText t={t} style={{ fontWeight: "600" }} numberOfLines={2} text={board.title || "Shared board"} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: t.space.xs }}>
              <Text style={t.text.meta}>{board.state === "stopped" ? "Stopped" : `Board · ${board.activeCount} working · ${board.waitingCount} waiting`}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs, backgroundColor: surface.hover(t), paddingHorizontal: t.space.sm, paddingVertical: t.space.xs, borderRadius: t.radius.control }}>
                <Text style={[t.text.meta, { color: t.c.accent, fontWeight: "500" }]}>Open board</Text>
                <Icon name="ArrowRight" size={12} color={t.c.accent} />
              </View>
            </View>
          </View>
        </Row> : null}
        {board && members.length ? <View style={{ height: 1, backgroundColor: surface.mark(t), marginVertical: t.space.xs }} /> : null}
        {members.length ? <Members t={t} members={members} openAgent={navigation ? (id) => navigation.openAgent({ agentId: id }) : undefined} /> : null}
        {split ? <>
          {board || members.length ? <Text style={t.text.meta}>Split results</Text> : null}
          {work}
        </> : null}
        {history ? <ProviderActivity t={t} history={history} inline /> : null}
      </>;
      const finishedPlan = !!brief?.steps.length && brief.state === "done" && brief.steps.every(step => step.status === "completed");
      const managed = board || members.length || split;
      const others: Partial<Record<ActivityCard, ReactNode>> = {
        swarm: managed || history || proposed || swarmError ? <>
          {proposed || swarmError ? work : null}
          {managed ? <Group t={t} icon="Network" title={title} summary={alerts} gap={t.space.xs} wrapSummary>{details}</Group>
            : history ? <ProviderActivity t={t} history={history} /> : null}
        </> : null,
        stats: stats ? <StatsCard t={t} client={client} agentId={agentId} workspaceId={workspaceId} /> : null,
        artifacts: artifactsCard,

        "close-out": <CleanUp key={agentId} t={t} client={client} view={view} hostId={host.id} workspaceId={workspaceId} busy={busy} act={act} keep={(itemId) => void dismiss(itemId)} trash={(file) => void act(`trash:${file.id}`, () => client.rpc(briefTrashFile, { agentId, itemId: file.id, identity: file.identity }), `Moved ${file.name} to the Trash`)} />,
      };
      return (
        <View style={{ flex: 1, minHeight: 0 }}>
        {/* The header stays while the cards scroll under it, with a line between them once they do. */}
        <View style={{ paddingHorizontal: t.space.md, paddingTop: t.space.md, borderBottomWidth: 1, borderBottomColor: scrolled ? t.c.border : "transparent" }}>
          <Header t={t} brief={brief} now={now} action={action} expanded={headerOpen} onToggle={() => setHeaderOpen(!headerOpen)} onRebuild={() => act("rebuild", () => client.rpc(briefRebuild, { agentId, fresh: true }), "Rebuilt from the chat")} busy={busy === "rebuild"} naming={naming} onName={() => void nameChat()} arranging={arranging} onArrange={() => setArranging(!arranging)} />
          {error ? <Text accessibilityRole="alert" style={t.text.danger}>Activities status is unconfirmed: {error}. Refresh to check current work.</Text> : null}
        </View>
         <CardScroller t={t} order={finishedPlan && !arranging && !savedOrder.length ? ["close-out", ...order.filter(card => card !== "close-out")] : order} onOrder={saveOrder} saveError={orderError} arranging={arranging} onArranged={() => setArranging(false)} onScrolled={setScrolled}>
           {headerOpen && brief?.state === "working" && action && action.detail !== action.label ? <Text selectable testID="activities-full-action" style={[t.text.meta, { lineHeight: t.text.body.lineHeight, paddingHorizontal: t.space.xs, paddingBottom: t.space.sm }]}>{action.detail}</Text> : null}
          {brief?.goal?.source === "model" && chatHeading(brief).from !== "goal" ? <RichText t={t} selectable style={{ color: t.c.foregroundMuted, paddingHorizontal: t.space.xs, paddingBottom: t.space.xs }} text={brief.goal.text} /> : null}
           {brief ? <BriefBlocks t={t} brief={brief} workspaceId={workspaceId} hostId={host.id} stepSupport={stepSupport} helper={view.helper} busy={busy} send={send} answer={answer} dismiss={dismiss} now={now} others={others} readReply={readReply} openAnswerChat={openAnswerChat ? (messageId) => void openAnswerChat(messageId).catch((cause: unknown) => toast.error(String(cause))) : undefined} copy={(text) => void copyText(text).then(() => toast.show("Copied"), (cause: unknown) => toast.error(String(cause)))} /> : <CardList t={t} cards={others} />}
        </CardScroller>
        </View>
      );
    };
    if (goalDriven) return <GoalWorkPanel {...({ agentId, params: { agentId }, theme, layout, navigation, tab, workspaceId, host } as PluginAgentPanelProps)} />;
    return <WithArtifacts on={artifacts} theme={theme} layout={layout} workspaceId={workspaceId} tab={tab} agentId={agentId}>{content}</WithArtifacts>;
  }
  return function ActivitiesPanel(props: PluginAgentPanelProps) {
    return <ActivitiesLook><Body key={props.params.agentId} agentId={props.params.agentId} theme={props.theme} layout={props.layout} navigation={props.navigation} tab={props.tab} workspaceId={props.workspaceId} host={props.host} /></ActivitiesLook>;
  };
}

// Activities in the right sidebar: one per workspace, showing the chat in focus (see activitiesChat).
export function createActivitiesSidebar(client: PluginClientContext, cards: OptionalCards = {}) {
  const Panel = createActivitiesPanel(client, cards);
  return function ActivitiesSidebar(props: PluginWorkspacePanelProps) {
    const last = useRef<string | null>(null);
    const agentId = useWorkspaceLayout(props.workspaceId, (state) => activitiesChat(state, last.current));
    last.current = agentId;
    const t = useTokens(props.theme, props.layout.compact, ACTIVITIES_TEXT_STEP);
    if (!agentId) {
      return (
        <ActivitiesLook><WithArtifacts on={!!cards.artifacts} theme={props.theme} layout={props.layout} workspaceId={props.workspaceId} tab={props.tab} agentId={null}>
          {(card) => (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: t.space.md, gap: t.space.md }}>
              <Text style={[t.text.meta, { paddingHorizontal: t.space.xs }]}>Open a chat in this workspace to see its Activities here.</Text>
              {card}
            </ScrollView>
          )}
        </WithArtifacts></ActivitiesLook>
      );
    }
    return <Panel {...(props as unknown as PluginAgentPanelProps)} params={{ agentId }} agentId={agentId} context="agent" />;
  };
}

// Facts about the pull requests, shown beside their title.
const PR_PILLS = ["merged", "repos"];
// What a card below already says.
const CARD_PILLS = [...PR_PILLS, "failed"];

// The chat's name, its state and since when, and short facts. What it is for scrolls with the cards, and only when the
// helper wrote it: the first message is often an answer ("1-a, 2-b"), and Started from holds it.
function Header({ t, brief, now, action, expanded, onToggle, onRebuild, onName, busy, naming, arranging, onArrange }: { t: Tokens; brief: Brief | null; now: Date; action: CurrentActivity | null; expanded: boolean; onToggle(): void; onRebuild(): void; onName(): void; busy: boolean; naming: boolean; arranging: boolean; onArrange(): void }) {
  const state = brief?.state ?? "idle";
  const heading = brief ? chatHeading(brief) : null;
  const since = brief?.stateSince ? ago(brief.stateSince, now)?.replace(/ ago$/, "") : null;
  const facts = brief ? briefPills(brief).filter((pill) => !CARD_PILLS.includes(pill.key)).map((pill) => pill.text) : [];
  const details = [since, ...facts].filter(Boolean).join(" · ");
  const title = heading?.text ?? "Untitled chat";
  const fullTitle = hideSecrets(heading?.from === "message" ? brief?.source?.text || title : title);
  const [titleClipped, setTitleClipped] = useState(false);
  const titleRef = useRef<Text>(null);
  const actionDetails = state === "working" && action && action.detail !== action.label;
  const canExpand = fullTitle !== title || titleClipped || !!actionDetails;
  const titleStyle = { flex: 1, minWidth: 0, color: t.c.foreground, fontSize: t.size("base"), lineHeight: t.text.body.lineHeight, fontWeight: "500" as const };
  const measureTitle = () => {
    if (Platform.OS !== "web" || expanded) return;
    const node = titleRef.current as unknown as { scrollHeight: number; clientHeight: number } | null;
    if (node) setTitleClipped(node.scrollHeight > node.clientHeight + 1);
  };
  useEffect(measureTitle, [title, expanded]);
  const titleText = <Text ref={titleRef} accessibilityRole="header" numberOfLines={expanded || Platform.OS !== "web" ? undefined : 2} style={titleStyle} onLayout={measureTitle}>{expanded ? fullTitle : title}</Text>;
  const titleRow = { flexDirection: "row" as const, alignItems: "center" as const, gap: t.space.sm, minHeight: t.compact ? 44 : 28 };
  return (
    <View style={{ gap: t.space.xs, paddingHorizontal: t.space.xs, paddingBottom: t.space.sm }} testID="activities-header">
      {canExpand || expanded ? <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? "Hide activity details" : "Show full title and activity"}: ${title}`} accessibilityState={{ expanded }} onPress={onToggle} style={titleRow}>
        {titleText}
        <Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={12} color={t.c.foregroundMuted} />
      </Pressable> : <View style={titleRow}>{titleText}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm, flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 100, flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
          <StateMark t={t} state={state} size={12} />
          <Text style={t.text.meta}>{STATE_LABEL[state]}</Text>
          {details ? <Text numberOfLines={1} style={[t.text.meta, { flex: 1, fontVariant: ["tabular-nums"] }]}>· {details}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
        {brief?.source && heading?.from !== "title" ? <IconButton t={t} size="sm" icon="Sparkles" label={naming ? "Naming this chat" : "Name this chat"} disabled={naming} onPress={onName} /> : null}
        <IconButton t={t} size="sm" icon="ArrowUpDown" tone={arranging ? t.c.accent : undefined} label={arranging ? "Done arranging cards" : "Arrange cards"} onPress={onArrange} />
        <IconButton t={t} size="sm" icon="RefreshCw" label={busy ? "Rebuilding" : "Rebuild from the chat"} disabled={busy} onPress={onRebuild} />
        </View>
      </View>
      {state === "working" && action && !(expanded && actionDetails) ? <Text testID="activities-current-action" numberOfLines={1} style={t.text.meta}>{action.label}</Text> : null}
      {!brief ? <Text style={t.text.meta}>No messages yet. This fills in after the first turn.</Text> : null}
    </View>
  );
}

const exitText = (exitCode: number | null) => (exitCode === null ? "failed" : `exit ${exitCode}`);

const fixRequest = (failed: Brief["failed"][number]) => {
  const command = failed.command.includes("\n") ? `\n\`\`\`\n${failed.command}\n\`\`\`\n` : ` \`${failed.command}\`. `;
  return `This command failed${failed.exitCode === null ? "" : ` with exit ${failed.exitCode}`}:${command}Find out why and fix it.`;
};

// What the command does and the line that says why it failed; on a press the whole command and what to do about it.
function FailedCommand({ t, failed, now, busy, send, dismiss, copy }: { t: Tokens; failed: Brief["failed"][number]; now: Date; busy: string | null; send(text: string): void; dismiss(...ids: string[]): void; copy(text: string): void }) {
  const [open, setOpen] = useState(false);
  const title = failed.title ?? commandTitle(failed.command);
  return (
    <View>
      <Row t={t} top onPress={() => setOpen(!open)} expanded={open} label={`${open ? "Hide" : "Show"} failed command ${title}, ${exitText(failed.exitCode)}`}>
        <FirstLine t={t}><Icon name="CircleX" size={ICON} color={t.c.statusDanger} /></FirstLine>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={open ? undefined : 1} style={[t.text.body, { fontFamily: "monospace", fontSize: t.size("code") }]}>{title}</Text>
          {failed.note || (!open && failed.exitCode !== null) ? <Text selectable={open} numberOfLines={open ? undefined : 2} style={t.text.meta}>{failed.note ?? exitText(failed.exitCode)}</Text> : null}
        </View>
        <RowEnd t={t} time={failed.at && formatElapsed(failed.at, now)} open={open} />
      </Row>
      {open ? (
        <Reveal><View style={{ gap: t.space.sm, paddingLeft: indent(t), paddingTop: t.space.xs, paddingBottom: t.space.sm }}>
          {failed.command !== title ? <Text selectable style={{ color: t.c.foreground, fontFamily: "monospace", fontSize: t.size("code"), padding: t.space.sm, borderRadius: t.radius.control, backgroundColor: surface.mark(t) }}>{failed.command}</Text> : null}
          <Text style={t.text.meta}>{[exitText(failed.exitCode), ago(failed.at, now)].filter(Boolean).join(" · ")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
            <CardButton t={t} icon="Wrench" label="Ask the agent to fix" disabled={!!busy} onPress={() => send(fixRequest(failed))} />
            <CardButton t={t} variant="ghost" icon="Copy" label="Copy command" onPress={() => copy(failed.command)} />
            <CardButton t={t} variant="ghost" icon="X" label="Dismiss" disabled={!!busy} onPress={() => dismiss(failed.id)} />
          </View>
        </View></Reveal>
      ) : null}
    </View>
  );
}

const stageColor = (t: Tokens, state: PrStage["state"]) => state === "done" ? t.c.statusSuccess : state === "current" ? t.c.statusWarning : state === "failed" ? t.c.statusDanger : surface.mark(t);

// How far a pull request is: one bar and its words per stage.
function PrStages({ t, stages }: { t: Tokens; stages: readonly PrStage[] }) {
  return (
    <View style={{ flexDirection: "row", gap: t.space.xs, paddingBottom: 4 }}>
      {stages.map((stage) => (
        <View key={stage.key} style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ height: 3, borderRadius: 1.5, backgroundColor: stageColor(t, stage.state) }} />
          <Text style={[t.text.meta, stage.state !== "next" && { color: t.c.foreground }]}>{stage.label}</Text>
        </View>
      ))}
    </View>
  );
}

const isFinished = (pr: Brief["prs"][number]) => !!pr.status && !stillOpen(pr.status);

type PrState = NonNullable<Brief["prs"][number]["status"]>["state"] | "unknown";
// GitHub's own marks and colours for where a pull request is: open green, merged purple, closed red. One not read yet is gray.
function PrMark({ t, state }: { t: Tokens; state: PrState }) {
  const merged = useCardHue(t, "merged");
  const color = state === "open" ? t.c.statusSuccess : state === "closed" ? t.c.statusDanger : state === "merged" ? merged : t.c.foregroundMuted;
  return <Icon name={state === "merged" ? "GitMerge" : state === "closed" ? "GitPullRequestClosed" : state === "draft" ? "GitPullRequestDraft" : "GitPullRequest"} size={ICON} color={color} />;
}

// The header already names the outcome when every request in a list merged. The stages still open separately.
function PullRequest({ t, pr, now, allMerged }: { t: Tokens; allMerged: boolean; pr: Brief["prs"][number]; now: Date }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const stages = pr.status ? prStages(pr.status) : [];
  const standing = prStanding(stages);
  const open = choice ?? !isFinished(pr);
  const title = pr.repo.split("/")[1];
  const name = `${title} #${pr.number}`;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Row t={t} onPress={() => void openExternalUrl(pr.url)} label={`Open ${pr.repo} pull request ${pr.number}${stages.length ? `: ${stages.map((stage) => stage.label).join(", ")}` : ""}`}>
            <PrMark t={t} state={pr.status?.state ?? "unknown"} />
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={[t.text.body, { flexShrink: 1, minWidth: 0 }]}>{title}</Text>
              <Text numberOfLines={1} style={[t.text.body, { flexShrink: 0 }]}>#{pr.number}</Text>
            </View>
            {!allMerged ? <Text numberOfLines={1} style={t.text.meta}>{standing?.label ?? ago(pr.at, now) ?? ""}</Text> : null}
          </Row>
        </View>
        {standing ? <View style={{ marginRight: -t.space.xs }}><IconButton t={t} size={t.compact ? "md" : "sm"} icon={open ? "ChevronDown" : "ChevronRight"} label={`${open ? "Hide" : "Show"} stages of ${name}`} onPress={() => setChoice(!open)} /></View> : null}
      </View>
      {standing && open ? <Reveal when={choice !== null}><View style={{ paddingBottom: t.space.sm }}><PrStages t={t} stages={stages} /><Text style={t.text.meta}>{ago(pr.at, now) ?? ""}</Text></View></Reveal> : null}
    </View>
  );
}

// A longer list of links starts folded.
const EVIDENCE_SHOWN = 3;
const EVIDENCE: Record<Brief["evidence"][number]["kind"], { label: string; icon: string }> = {
  dashboard: { label: "Dashboard", icon: "ChartLine" }, logs: { label: "Logs", icon: "ScrollText" }, trace: { label: "Trace", icon: "Activity" },
  issue: { label: "Issue", icon: "CircleDot" }, run: { label: "Run", icon: "CirclePlay" }, other: { label: "Link", icon: "Link" },
};

// A press answers the only question. Several are answered in one message, since any message settles them all: each press
// picks an answer, and one button sends what was picked.
function Questions({ t, questions, busy, answer, dismiss }: { t: Tokens; questions: Brief["questions"]; busy: string | null; answer(text: string, ...ids: string[]): void; dismiss(...ids: string[]): void }) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const several = questions.length > 1;
  const chosen = questions.filter((question) => question.answers.includes(picked[question.id] ?? ""));
  const choices = questions.filter((question) => question.answers.length).length;
  const divided = { borderTopWidth: 1, borderTopColor: surface.mark(t), paddingTop: t.space.md };
  return (
    <>
      {questions.map((question, index) => (
        <View key={question.id} style={[{ gap: t.space.sm }, index > 0 && divided]}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: t.space.sm }}>
            <RichText t={t} selectable text={question.text} style={{ flex: 1 }} />
            <View style={{ marginTop: -2, marginRight: -t.space.xs }}><IconButton t={t} size={t.compact ? "md" : "sm"} icon="X" label="Dismiss" disabled={!!busy} onPress={() => dismiss(question.id)} /></View>
          </View>
          {question.answers.length ? <View accessibilityRole={several ? "radiogroup" : undefined} accessibilityLabel={several ? plainLine(question.text) : undefined} style={{ flexDirection: "row", flexWrap: "wrap", gap: t.space.xs }}>
            {question.answers.map((text) => {
              const checked = picked[question.id] === text;
              return <CardButton key={text} t={t} label={text} disabled={!!busy} accessibilityLabel={`Answer ${text}`} checked={several ? checked : undefined}
                onPress={() => (several ? setPicked({ ...picked, [question.id]: text }) : answer(text, question.id))} />;
            })}
          </View> : null}
        </View>
      ))}
      {several && choices ? (
        <View style={[{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: t.space.sm }, divided]}>
          <Text style={t.text.meta}>{`${chosen.length} of ${choices} picked`}</Text>
          <CardButton t={t} variant="primary" icon="Send" label={busy === "answer" ? "Sending…" : "Send answers"} disabled={!!busy || !chosen.length} onPress={() => answer(chosen.map((question) => `${plainLine(question.text)}\n${picked[question.id]}`).join("\n\n"), ...questions.map((question) => question.id))} />
        </View>
      ) : null}
    </>
  );
}

function TaskListInfo({ t, open, onPress }: { t: Tokens; open: boolean; onPress(): void }) {
  return <Button t={t} size="sm" variant="ghost" icon="Info" accessibilityLabel={open ? "Hide task list details" : "Task list details"} style={{ width: t.compact ? 44 : 24, height: t.compact ? 44 : 24 }} onPress={onPress} />;
}

function TaskListDetails({ t, brief }: { t: Tokens; brief: Brief }) {
  const source = brief.stepsSource;
  const date = source?.at ? new Date(source.at) : null;
  const when = date && Number.isFinite(date.getTime()) ? `${date.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getMonth()]} ${date.getFullYear()}` : null;
  return <View style={{ gap: t.space.xs }}>
      <Text style={t.text.meta}>{when ? `Last updated ${when}` : "Update date unknown"}</Text>
      {source?.request ? <><Text style={t.text.meta}>From this request</Text><RichText t={t} selectable text={source.request} /></> : <Text style={t.text.meta}>Original request unknown.</Text>}
      <Text style={t.text.meta}>Task status is reported by the agent, not independently checked.</Text>
  </View>;
}

function StepsSupportNote({ t, support }: { t: Tokens; support: StepsSupport | null }) {
  return support && support.status !== "available" ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{support.reason}</Text> : null;
}

function PreviousSteps({ t, brief, support }: { t: Tokens; brief: Brief; support: StepsSupport | null }) {
  const [open, setOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const known = Boolean(brief.stepsSource?.requestId && brief.latestRequestId);
  const done = brief.steps.filter(step => step.status === "completed").length;
  const cancelled = brief.steps.filter(step => step.status === "cancelled").length;
  return <Section t={t} icon="ListChecks" title="Tasks" gap={t.space.sm} action={<TaskListInfo t={t} open={detailsOpen} onPress={() => setDetailsOpen(!detailsOpen)} />}>
    <Text style={t.text.heading}>{!brief.whole ? "Task history incomplete" : known ? "No current tasks" : "Saved tasks"}</Text>
    <Text style={t.text.meta}>{!brief.whole ? "Earlier messages are still missing." : known ? "The latest request has no updated task list." : "We cannot tell which request this list belongs to."}</Text>
    <StepsSupportNote t={t} support={support} />
    <TextButton t={t} icon={open ? "ChevronUp" : "ChevronDown"} label={open ? "Hide previous tasks" : known ? "View previous tasks" : "View saved tasks"} onPress={() => setOpen(!open)} />
    {open ? <View style={{ gap: t.space.sm, borderTopWidth: 1, borderColor: surface.line(t), paddingTop: t.space.sm }}>
      <Text style={t.text.meta}>{done} of {brief.steps.length} completed{cancelled ? ` · ${cancelled} cancelled` : ""}</Text>
      {brief.steps.map((step, index) => <Row key={`${index}:${step.text}`} t={t}><StepMark t={t} state={step.status} running={false} size={ICON} /><RichText t={t} style={{ flex: 1, color: t.c.foregroundMuted }} text={`${step.text}${step.status === "in_progress" ? " (not finished)" : step.status === "cancelled" ? " (cancelled)" : ""}`} /></Row>)}
    </View> : null}
    {detailsOpen ? <TaskListDetails t={t} brief={brief} /> : null}
  </Section>;
}

function BriefBlocks({ t, brief, workspaceId, hostId, stepSupport, helper, busy, send, answer, dismiss, copy, now, others, readReply, openAnswerChat }: { workspaceId: string; hostId: string; stepSupport: StepsSupport | null; others: Partial<Record<ActivityCard, ReactNode>>; readReply(at: string): Promise<string | null>; openAnswerChat?(messageId: string | null): void; t: Tokens; brief: Brief; helper: boolean; busy: string | null; send(text: string): void; answer(text: string, ...ids: string[]): void; dismiss(...ids: string[]): void; copy(text: string): void; now: Date }) {
  const [expandedStepsFor, setExpandedStepsFor] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const stepsIdentity = JSON.stringify([brief.stepsSource?.requestId, brief.stepsSource?.request, brief.steps.map(step => step.text)]);
  const detailsOpen = detailsFor === stepsIdentity;
  useEffect(() => { setDetailsFor(null); }, [stepsIdentity]);
  const stepsOpen = expandedStepsFor === stepsIdentity;
  const stepsColor = useCardHue(t, "done");
  const [allPrs, setAllPrs] = useState(false);
  const asks = brief.permissions.length + brief.questions.length;
  const questionSource = brief.questions.find((question) => question.messageId)?.messageId ?? null;
  const jumpToQuestion = Platform.OS === "web" ? questionSource : null;
  // A failure sits under the step it happened in; one whose step is not known, or gone, is listed on its own.
  const currentSteps = stepsAreCurrent(brief);
  const ofStep = brief.failed.flatMap((failed) => (currentSteps && failed.stepIndex !== null && failed.stepIndex < brief.steps.length ? [{ failed, index: failed.stepIndex }] : []));
  const loose = brief.failed.filter((failed) => !ofStep.some((entry) => entry.failed === failed));
  // A failure of the latest turn is about how the chat stands now; an older one waits behind its title.
  const isCurrent = (failed: Brief["failed"][number]) => brief.state === "failed" || (failed.turnId !== null && failed.turnId === brief.activity[0]?.turnId);
  const stepsFailed = ofStep.filter((entry) => isCurrent(entry.failed)).length;
  const stepsDone = brief.steps.filter((step) => step.status === "completed").length;
  const stepsCancelled = brief.steps.filter(step => step.status === "cancelled").length;
  const stepExceptions = [stepsCancelled ? `${stepsCancelled} cancelled` : null, stepsFailed ? `${stepsFailed} failed` : null].filter(Boolean).join(" · ");
  const prs = shownPrs(brief.prs, isFinished, allPrs);
  const prFacts = briefPills(brief).filter((pill) => PR_PILLS.includes(pill.key));
  const merged = prFacts.find((pill) => pill.key === "merged");
  const prSummary = [merged ? null : brief.prs.length, ...prFacts.map((pill) => pill.text)].filter(Boolean).join(" · ");
  const failedCommand = (failed: Brief["failed"][number]) => <FailedCommand key={failed.id} t={t} failed={failed} now={now} busy={busy} send={send} dismiss={dismiss} copy={copy} />;
  const cards: Partial<Record<ActivityCard, ReactNode>> = {
      ...others,
      timeline: <TimelineCard t={t} brief={brief} now={now} />,
      "files-changed": <ChangedFiles t={t} brief={brief} now={now} />,
      "needs-you": asks === 0 ? null : <Section t={t} icon="Hand" title={`Needs you · ${asks}`} tone={t.c.statusWarning} gap={t.space.md} action={openAnswerChat ? <IconButton t={t} size={t.compact ? "md" : "sm"} icon="ArrowUpRight" label={jumpToQuestion ? "Go to question in chat" : "Open chat"} onPress={() => openAnswerChat(jumpToQuestion)} /> : null}>
        {brief.permissions.map((permission) => <Row key={permission.id} t={t}><Icon name="ShieldAlert" size={ICON} color={t.c.statusWarning} /><Text style={[t.text.body, { flex: 1 }]}>Permission: {permission.title}. Answer it in the chat.</Text></Row>)}
        <Questions t={t} questions={brief.questions} busy={busy} answer={answer} dismiss={dismiss} />
      </Section>,
      steps: brief.steps.length && !currentSteps ? <PreviousSteps key={stepsIdentity} t={t} brief={brief} support={stepSupport} /> : brief.steps.length ? (
        <Group key={`${brief.stepsSource?.requestAt ?? "unknown"}:${currentSteps}`} t={t} icon="ListChecks" title="Tasks" summary={`${stepsDone} of ${brief.steps.length} done`} defaultOpen={currentSteps && (stepsDone + stepsCancelled < brief.steps.length || stepsFailed > 0)} action={<TaskListInfo t={t} open={detailsOpen} onPress={() => setDetailsFor(detailsOpen ? null : stepsIdentity)} />} detail={detailsOpen ? <TaskListDetails t={t} brief={brief} /> : null}>
          <StepsSupportNote t={t} support={stepSupport} />
          {!brief.whole ? <Text style={t.text.meta}>Only part of this chat's history has been read. Task context may be incomplete.</Text> : null}
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: brief.steps.length, now: stepsDone }} style={{ height: 4, marginBottom: t.space.sm, borderRadius: 2, backgroundColor: surface.mark(t), overflow: "hidden" }}>
            <Fill share={stepsDone / brief.steps.length} height={4} color={stepsColor} />
          </View>
          {stepExceptions ? <Text style={[t.text.meta, { marginBottom: t.space.xs }]}>{stepExceptions}</Text> : null}
          {shownSteps(brief.steps, stepsOpen, ofStep.map((entry) => entry.index)).map(({ step, index }) => (
            <View key={`${index}:${step.text}`}>
            <Row t={t}>
              <StepMark t={t} state={step.status} running={false} size={ICON} />
              <RichText t={t} style={[{ flex: 1 }, step.status === "completed" && { color: t.c.foregroundMuted }]} text={`${step.text}${step.status === "in_progress" ? " (reported in progress)" : step.status === "cancelled" ? " (cancelled)" : ""}`} />
            </Row>
            {ofStep.some((entry) => entry.index === index) ? <View style={{ paddingLeft: indent(t) }}>{ofStep.filter((entry) => entry.index === index).map((entry) => failedCommand(entry.failed))}</View> : null}
            </View>
          ))}
          {brief.steps.length > STEPS_SHOWN ? <TextButton t={t} icon={stepsOpen ? "ChevronUp" : "ChevronDown"} label={stepsOpen ? "Show fewer tasks" : `Show all ${brief.steps.length} tasks`} onPress={() => setExpandedStepsFor(stepsOpen ? null : stepsIdentity)} /> : null}
        </Group>
      ) : <Section t={t} icon="ListChecks" title="Tasks" gap={t.space.xs}><Text style={t.text.heading}>{!brief.whole ? "Task history incomplete" : "No current tasks"}</Text><Text style={t.text.meta}>{!brief.whole ? "Some messages have not been read yet. Refresh to check again." : "Tasks appear when the agent updates its task list. Not every request needs one."}</Text><StepsSupportNote t={t} support={stepSupport} /></Section>,
      "pull-requests": brief.prs.length ? (
        <Group t={t} icon="GitPullRequest" title="Pull requests" summary={prSummary}>
          {prs.map((pr) => <PullRequest key={pr.url} t={t} pr={pr} now={now} allMerged={merged?.tone === "success"} />)}
          {allPrs || prs.length < brief.prs.length ? <TextButton t={t} icon={allPrs ? "ChevronUp" : "ChevronDown"} label={allPrs ? "Show fewer pull requests" : `Show all ${brief.prs.length} pull requests`} onPress={() => setAllPrs(!allPrs)} /> : null}
        </Group>
      ) : null,
      failed: loose.length ? (
        <Group t={t} icon="SquareTerminal" title="Failed commands" summary={loose.length} defaultOpen={loose.some(isCurrent)}>
          {loose.map((failed) => failedCommand(failed))}
          {loose.length > 1 ? <TextButton t={t} icon="ListX" label="Dismiss all" accessibilityLabel="Dismiss all failed commands" disabled={!!busy} onPress={() => dismiss(...loose.map((failed) => failed.id))} /> : null}
        </Group>
      ) : null,
      evidence: brief.evidence.length ? (
        <Group t={t} icon="Link" title="Evidence" summary={brief.evidence.length} defaultOpen={brief.evidence.length <= EVIDENCE_SHOWN}>
          {brief.evidence.map((link) => (
            <Row key={link.id} t={t} onPress={() => void openExternalUrl(link.url)} label={`Open ${link.label}`}>
              <Icon name={EVIDENCE[link.kind].icon} size={ICON} color={t.c.accent} />
              <Text numberOfLines={1} style={[t.text.body, { flex: 1, minWidth: 0 }]}>{link.label}</Text>
              <Text style={t.text.meta}>{[EVIDENCE[link.kind].label, ago(link.at, now)].filter(Boolean).join(" · ")}</Text>
            </Row>
          ))}
        </Group>
      ) : null,
      paste: brief.paste.length ? (
        <Group t={t} icon="ClipboardPaste" title="Ready to paste" summary={brief.paste.length} gap={t.space.md}>
          {brief.paste.map((item) => (
            <View key={item.id} style={{ gap: t.space.sm }}>
              <Text style={t.text.label}>{item.label}</Text>
              <Excerpt t={t} text={item.text} name={item.label} />
              <View style={{ flexDirection: "row", gap: t.space.xs }}><CardButton t={t} icon="Copy" label="Copy" onPress={() => copy(item.text)} /><CardButton t={t} variant="ghost" icon="X" label="Dismiss" disabled={!!busy} onPress={() => dismiss(item.id)} /></View>
            </View>
          ))}
        </Group>
      ) : null,
      history: <History t={t} brief={brief} now={now} readReply={readReply} workspaceId={workspaceId} hostId={hostId} />,
      source: brief.source ? (
        <Group t={t} icon="Flag" title="Started from" defaultOpen={false} gap={t.space.xs} summary={ago(brief.source.at, now)}>
          <Excerpt t={t} text={brief.source.text} name="the first message" />
          {brief.source.link ? <Text selectable style={t.text.meta}>{brief.source.link}</Text> : null}
        </Group>
      ) : null,
  };
  return <CardList t={t} cards={cards} />;
}

const callLabel = { completed: "Completed", failed: "Failed", running: "Last reported running", canceled: "Canceled", unknown: "Status unknown" };

function ProviderActivity({ t, history, inline = false }: { t: Tokens; history: ReturnType<typeof callHistory>; inline?: boolean }) {
  const [all, setAll] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const { rows, summary, completed } = history;
  const open = choice ?? !completed;
  const title = "Subagent calls";
  const body = <>
    {rows.slice(0, all ? rows.length : 5).map(call => (
      <View key={call.id} style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm, minHeight: 24 }}>
        <Text style={[t.text.body, { flex: 1, minWidth: 0 }]}>{call.title}</Text>
        {!completed ? <Text style={[call.status === "failed" ? t.text.danger : t.text.meta, { maxWidth: "55%", textAlign: "right" }]}>{callLabel[call.status]}</Text> : null}
      </View>
    ))}
    {rows.length > 5 ? <TextButton t={t} icon={all ? "ChevronUp" : "ChevronDown"} label={all ? "Show fewer calls" : `Show all ${rows.length} calls`} onPress={() => setAll(!all)} /> : null}
  </>;
  if (!inline) return <Group t={t} icon="History" title={title} summary={summary} defaultOpen={!completed} gap={t.space.xs} wrapSummary>{body}</Group>;
  return <View style={{ borderTopWidth: 1, borderTopColor: t.c.border, marginTop: t.space.xs, paddingTop: t.space.xs, gap: t.space.xs }}>
    <Row t={t} expanded={open} label={`${open ? "Hide" : "Show"} ${title}, ${summary}`} onPress={() => setChoice(!open)}>
      <Icon name="History" size={ICON} color={t.c.foregroundMuted} />
      <GroupSummary t={t} title={title} summary={summary} />
      <FoldArrow t={t} open={open} size={ICON} />
    </Row>
    {open ? body : null}
  </View>;
}

function Members({ t, members, openAgent }: { t: Tokens; members: readonly Member[]; openAgent?: (id: string) => void }) {
  const workingColor = useCardHue(t, "work");
  return (
    <>
      {[...members].sort((a, b) => Number(!!b.needsYou) - Number(!!a.needsYou)).map((member) => {
        const name = member.title ?? "Untitled agent";
        const status = member.needsYou && member.state !== "waiting" ? `${STATE_LABEL[member.state]} · ${member.needsYou} need${member.needsYou === 1 ? "s" : ""} you` : STATE_LABEL[member.state];
        return <Row key={member.agentId} t={t} onPress={openAgent ? () => openAgent(member.agentId) : undefined} label={`Open ${name}, ${status}`}>
          <Text numberOfLines={1} style={[t.text.body, { flex: 1, minWidth: 0 }, member.state === "done" && !member.needsYou && { color: t.c.foregroundMuted }]}>{name}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs, maxWidth: "60%" }}>
            {member.state === "working" ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: workingColor }} /> : <StateMark t={t} state={member.state} size={12} />}
            <Text style={[t.text.meta, { flexShrink: 1 }]}>{status}</Text>
          </View>
          {openAgent ? <Icon name="ChevronRight" size={12} color={t.c.foregroundMuted} /> : null}
        </Row>;
      })}
    </>
  );
}

function SwarmBlock({ t, live, swarm, busy, onBoard, onStart, onDiscard, onFinish, openAgent }: { t: Tokens; live: readonly Member[]; swarm: Swarm; busy: string | null; onBoard?: () => void; onStart(): void; onDiscard(): void; onFinish(): void; openAgent?: (id: string) => void }) {
  const clash = overlaps(swarm.parts);
  if (swarm.status === "running" || swarm.status === "stopped") {
    const reported = swarm.members.filter((member) => member.result !== null).length;
    return (
      <>
        <RichText t={t} text={swarm.summary} />
        <Text style={t.text.meta}>{swarm.resultsSentAt ? "Results were sent to this chat." : `${reported} of ${swarm.members.length} parts reported. Results go to this chat when all have.`}</Text>
        {swarm.error ? <Text accessibilityRole="alert" style={t.text.danger}>{swarm.error}</Text> : null}
        {swarm.members.map(member => {
          const child = live.find(entry => entry.agentId === member.agentId);
          const report = member.result !== null ? "Reported" : member.gone ? "Archived" : swarm.resultsSentAt ? "No report" : member.latest ? "Needs a look" : "";
          const status = child ? [STATE_LABEL[child.state], child.needsYou ? `${child.needsYou} need${child.needsYou === 1 ? "s" : ""} you` : "", report].filter(Boolean).join(" · ") : report || "Awaiting report";
          return <Row key={member.agentId} t={t} onPress={openAgent && !member.gone ? () => openAgent(member.agentId) : undefined} label={`Open ${member.title}`}>
            {child ? <StateMark t={t} state={child.state} size={ICON} /> : <Icon name={member.result !== null ? "CircleCheck" : "CircleAlert"} size={ICON} color={t.c.foregroundMuted} />}
            <View style={{ flex: 1 }}>
              <Text style={t.text.body}>{member.title}</Text>
              <Text style={t.text.meta}>{status}</Text>
            </View>
          </Row>;
        })}
        {!swarm.resultsSentAt ? <View style={{ flexDirection: "row" }}><CardButton t={t} variant="secondary" icon="Send" label={busy === "swarm:finish" ? "Sending…" : "Finish now"} disabled={!!busy} accessibilityLabel="Finish now: send the parts that reported, and stop waiting for the rest" onPress={onFinish} /></View> : null}
      </>
    );
  }
  return (
    <Section t={t} icon="Network" title={`Proposed goal · ${swarm.parts.length} outcomes`} tone={t.c.accent} gap={t.space.md}>
      <RichText t={t} text={swarm.summary} />
      <Text style={t.text.meta}>Coordinator runs on {swarm.model ?? "this chat's model"}{swarm.mode ? ` in ${swarm.mode} mode` : ""}. Starting workers uses your provider quota.</Text>
      {swarm.autoAccept || (swarm.mode && /bypass|full|yolo|never/i.test(swarm.mode)) ? <Text accessibilityRole="alert" style={{ color: t.c.statusWarning, fontSize: t.text.meta.fontSize }}>This chat runs tools without asking. Workers can inherit that permission.</Text> : null}
      {swarm.parts.map((part, index) => (
        <View key={`${index}:${part.title}`} style={{ gap: 2 }}>
          <Text style={t.text.body}>{index + 1}. {part.title}</Text>
          <RichText t={t} style={t.text.meta} text={part.goal} />
          <Text style={t.text.meta}>Files: {part.files.length ? part.files.join(", ") : "not named"} · Done when: {part.done}</Text>
        </View>
      ))}
      {clash.length ? <Text accessibilityRole="alert" style={{ color: t.c.statusWarning, fontSize: t.text.meta.fontSize }}>Overlap: {clash.map((entry) => `${entry.file} is in ${entry.parts.join(" and ")}`).join("; ")}. Two agents editing one file can undo each other's work.</Text> : null}
      <Text style={t.text.meta}>One coordinator owns these outcomes, works inline or delegates independent work, and checks evidence before completion. Workers share this workspace; declared file ownership is a coordination guard, not a sandbox.</Text>
      <View style={{ flexDirection: "row", gap: t.space.sm, flexWrap: "wrap" }}>
        <Button t={t} variant="primary" icon="Play" label={busy === "swarm:start" || busy === "swarm:board" ? "Starting…" : "Start Swarm"} disabled={!!busy} onPress={onBoard ?? onStart} />
        <Button t={t} variant="ghost" icon="X" label="Discard" disabled={!!busy} onPress={onDiscard} />
      </View>
    </Section>
  );
}
