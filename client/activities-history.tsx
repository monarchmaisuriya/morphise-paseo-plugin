// The whole chat in Activities: what the agent is doing now, and every turn before that with what was asked and done.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRpc, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { decisions } from "../shared/activity-insights";
import { findHistoryTurns, type Brief, type Turn } from "../shared/chat-brief";
import { plainLine } from "../shared/markdown-text";
import { formatElapsed } from "../shared/time-text";
import { FirstLine, Group, ICON, indent, RichText, Row, RowEnd, surface, TextButton } from "./activities-parts";
import { DoneMark, Reveal } from "./activities-look";
import { pastTurns } from "./activities-target";
import { Prose } from "./polish/rows/prose";
import { Field, Icon, IconButton, type Tokens } from "./ui/kit";
import { openLink } from "./open-link";

export const ago = (at: string | null, now: Date) => { if (!at) return null; const elapsed = formatElapsed(at, now); return elapsed === "now" ? "just now" : `${elapsed} ago`; };

const OUTCOME = { completed: null, failed: "Failed", canceled: "Stopped" } as const;
const TURNS_SHOWN = 5;
const count = (value: number, one: string) => `${value} ${one}${value === 1 ? "" : "s"}`;

// How a turn ended, on the line that runs down the history.
function TurnMark({ t, outcome }: { t: Tokens; outcome: Turn["outcome"] }) {
  if (outcome === "completed") return <DoneMark t={t} size={ICON} />;
  return <Icon name={outcome === "failed" ? "CircleX" : "CircleSlash"} size={ICON} color={outcome === "failed" ? t.c.statusDanger : t.c.foregroundMuted} />;
}

// What was asked, the start of the reply, and what the turn did; on a press the steps it finished and the whole reply.
function PastTurn({ t, turn, answer, last, now, readReply, openOutput }: { t: Tokens; turn: Turn; answer: string | null; last: boolean; now: Date; readReply(at: string): Promise<string | null>; openOutput(path: string): void }) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<{ reply: string | null } | "reading" | "failed" | null>(null);
  const outcome = OUTCOME[turn.outcome];
  const title = turn.request || turn.text || "(no reply)";
  const facts = [outcome, turn.edits ? count(turn.edits, "file change") : null, turn.finished.length ? `${count(turn.finished.length, "step")} finished` : null].filter(Boolean).join(" · ");
  const more = turn.replyKept || (!!turn.reply && turn.reply !== plainLine(turn.text));
  const canOpen = more || turn.finished.length > 0 || !!turn.outputs?.length;
  const fetchReply = () => {
    if (!turn.replyKept || !turn.at || read === "reading" || (read && read !== "failed")) return;
    setRead("reading");
    readReply(turn.at).then((reply) => setRead({ reply }), () => setRead("failed"));
  };
  const reply = turn.reply ?? (typeof read === "object" ? read?.reply : null);
  // The line runs from under this turn's mark to over the next one's.
  const markMiddle = 6 + t.text.body.lineHeight / 2, clear = ICON / 2 + 3;
  return (
    <View>
      {last ? null : <View pointerEvents="none" style={{ position: "absolute", left: ICON / 2 - 0.5, top: markMiddle + clear, bottom: clear - markMiddle, width: 1, backgroundColor: surface.line(t) }} />}
      <Row t={t} top onPress={canOpen ? () => { if (!open) fetchReply(); setOpen(!open); } : undefined} expanded={canOpen ? open : undefined} label={`${open ? "Hide" : "Show"} turn: ${plainLine(title).slice(0, 80)}`}>
        <FirstLine t={t}><TurnMark t={t} outcome={turn.outcome} /></FirstLine>
        <View style={{ flex: 1, minWidth: 0, gap: 2, paddingBottom: t.space.xs }}>
          <RichText t={t} numberOfLines={open ? undefined : 2} text={title} />
          {turn.request && turn.text && !(open && more) ? <Text numberOfLines={open ? undefined : 1} style={t.text.meta}>{plainLine(turn.text)}</Text> : null}
          {facts ? <Text style={[t.text.meta, turn.outcome === "failed" && { color: t.c.statusDanger }]}>{facts}</Text> : null}
          {turn.asked ? (
            <View style={{ gap: 2, marginTop: 2, paddingLeft: t.space.sm, borderLeftWidth: 2, borderLeftColor: surface.mark(t) }}>
              <Text numberOfLines={open ? undefined : 2} style={t.text.meta}><Text style={{ fontWeight: "600" }}>Asked </Text>{turn.asked}</Text>
              <Text numberOfLines={open ? undefined : 2} style={t.text.meta}><Text style={{ fontWeight: "600" }}>{answer ? "Answered " : ""}</Text>{answer ? plainLine(answer) : "Not answered yet"}</Text>
            </View>
          ) : null}
        </View>
        <RowEnd t={t} time={turn.at && formatElapsed(turn.at, now)} open={canOpen ? open : undefined} />
      </Row>
      {open ? (
        <Reveal><View style={{ gap: t.space.sm, paddingLeft: indent(t), paddingBottom: t.space.md }}>
          {turn.finished.length ? <View>{turn.finished.map((step, index) => <Row key={`${index}:${step}`} t={t}><DoneMark t={t} size={ICON} /><RichText t={t} style={{ flex: 1 }} text={step} /></Row>)}</View> : null}
          {more && reply ? <Prose text={reply} /> : null}
          {turn.outputs?.map((output) => <TextButton key={output} t={t} icon={/^https?:\/\//i.test(output) ? "Link" : "File"} label={output} onPress={() => openOutput(output)} />)}
          {read === "reading" ? <Text style={t.text.meta}>Reading the reply…</Text> : null}
          {read === "failed" ? <View><Text accessibilityRole="alert" style={t.text.danger}>The reply could not be read.</Text><TextButton t={t} icon="RotateCw" label="Try again" onPress={fetchReply} /></View> : null}
          {typeof read === "object" && read && read.reply === null ? <Text style={t.text.meta}>The reply is no longer kept here. It is in the chat.</Text> : null}
        </View></Reveal>
      ) : null}
    </View>
  );
}

export function History({ t, brief, now, readReply, workspaceId, hostId }: { t: Tokens; brief: Brief; now: Date; readReply(at: string): Promise<string | null>; workspaceId: string; hostId: string }) {
  const [all, setAll] = useState(false);
  const [onlyDecisions, setOnlyDecisions] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [term, search] = useState("");
  useEffect(() => {
    if (!searchOpen) return;
    const timer = setTimeout(() => search(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);
  const rpc = useRpc(findHistoryTurns);
  const toast = useToast();
  const layout = useWorkspaceLayout(workspaceId);
  const results = useQuery({ queryKey: ["morphise-history-search", hostId, brief.agentId, brief.updatedAt, term], queryFn: () => rpc({ agentId: brief.agentId, query: term }), enabled: !!term, retry: false, gcTime: 0, refetchOnWindowFocus: false });
  const openOutput = (output: string) => {
    if (/^https?:\/\//i.test(output)) { void openLink(output, { workspaceId }).catch((error: unknown) => toast.error(String(error))); return; }
    try { layout.open({ panelId: "paseo/file", params: { path: output } }); }
    catch (error) { toast.error(String(error)); }
  };
  const past = pastTurns(brief);
  if (!past.length) return null;
  // A question's answer is the message after it, which may be the turn that runs now.
  const answers = new Map(decisions(brief).map((decision) => [decision.at, decision.answer]));
  const decided = past.filter((turn) => turn.asked);
  const filtered = term ? past.filter((turn) => turn.at !== null && results.data?.matches.includes(turn.at)) : past;
  const turns = onlyDecisions && decided.length ? filtered.filter((turn) => turn.asked) : filtered;
  const shown = all ? turns : turns.slice(0, TURNS_SHOWN);
  return (
    <Group t={t} icon="History" title="History" summary={[count(past.length, "turn"), decided.length ? count(decided.length, "decision") : null].filter(Boolean).join(" · ")} action={(expand) => <IconButton t={t} size="sm" icon={searchOpen ? "X" : "Search"} label={searchOpen ? "Close history search" : "Search history"} onPress={() => {
      if (searchOpen) { setQuery(""); search(""); } else expand();
      setSearchOpen(!searchOpen);
    }} />}>
      {searchOpen ? <Field t={t} accessibilityLabel="Search turns" placeholder="Search turns" icon="Search" bare plain autoFocus maxLength={200} value={query} onChangeText={setQuery} onSubmit={() => search(query.trim())} /> : null}
      {term && results.isError ? <Text accessibilityRole="alert" style={t.text.danger}>History search could not load.</Text> : term && results.isFetching ? <Text style={t.text.meta}>Searching turns…</Text> : term && !turns.length ? <Text style={t.text.meta}>No matching turns.</Text> : null}
      {decided.length ? <TextButton t={t} icon={onlyDecisions ? "List" : "MessageCircleQuestionMark"} label={onlyDecisions ? "Show every turn" : `Show only the ${count(decided.length, "decision")}`} onPress={() => setOnlyDecisions(!onlyDecisions)} /> : null}
      {shown.map((turn, index) => <PastTurn key={`${turn.at}:${turn.turnId ?? turns.length - index}`} t={t} turn={turn} answer={answers.get(turn.at) ?? null} last={index === shown.length - 1} now={now} readReply={readReply} openOutput={openOutput} />)}
      {turns.length > TURNS_SHOWN ? <TextButton t={t} icon={all ? "ChevronUp" : "ChevronDown"} label={all ? "Show fewer turns" : `Show all ${turns.length} turns`} onPress={() => setAll(!all)} /> : null}
      {brief.whole ? null : <Text style={t.text.meta}>Earlier turns of this chat are not listed yet.</Text>}
    </Group>
  );
}
