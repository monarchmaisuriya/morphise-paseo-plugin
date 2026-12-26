type AgentTimelineItem = Awaited<ReturnType<PaseoAgentTimelineHandle["refetch"]>>["entries"][number]["item"];
type ToolCallDetail = Extract<AgentTimelineItem, { type: "tool_call" }>["detail"];
import path from "node:path";
import type { PaseoAgent, PaseoApi, PaseoAgentTimelineHandle } from "./sdk";
import type { Swarm } from "./store";
import { SWARM_STATUS_TOOL } from "../../shared/team/tool-names";
import { oneLine, replyQuestion, setLiveSummary, thinkingHeading, type TranscriptSummary } from "./swarm-engine";

/** Snapshots within this time share one read. */
const REFRESH_MS = 1_500;
const TAIL = 12;
const COUNT_PAGE = 256;

const OWN_TOOLS: [suffix: string, label: string][] = [
  [SWARM_STATUS_TOOL, "Reading team status"],
  ["paseo_swarm_post_message", "Posting to the board"],
  ["paseo_swarm_read_board", "Reading the board"],
  ["paseo_swarm", "Managing the swarm"],
];

export function isBusy(agent: PaseoAgent) {
  return agent.status === "running" || agent.status === "initializing";
}

export function modelLabel(agent: Pick<PaseoAgent, "provider" | "model">) {
  return agent.model ? `${agent.provider}/${agent.model}` : agent.provider;
}

function describe(detail: ToolCallDetail, name: string): string {
  const own = OWN_TOOLS.find(([suffix]) => name.endsWith(suffix));
  if (own) return own[1];
  switch (detail.type) {
    case "shell":
      return `Run ${detail.command}`;
    case "read":
      return `Read ${path.basename(detail.filePath)}`;
    case "edit":
      return `Edit ${path.basename(detail.filePath)}`;
    case "write":
      return `Write ${path.basename(detail.filePath)}`;
    case "search":
      return `Search ${detail.query}`;
    case "fetch":
      return `Fetch ${detail.url}`;
    case "sub_agent":
      return detail.description || "Running a subagent";
    case "plan":
      return "Planning";
    case "plain_text":
      return detail.label || name;
    default:
      return name;
  }
}

/** What the board engine reads from agy's transcript.jsonl, taken from a Paseo session instead. */
export function summarize(
  agent: Pick<PaseoAgent, "status" | "lastError" | "backgroundWork" | "pendingPermissions">,
  entries: { item: AgentTimelineItem; timestamp: string }[],
  steps: number,
): TranscriptSummary {
  const busy = agent.status === "running" || agent.status === "initializing";
  const background = !busy && Boolean(agent.backgroundWork?.count);
  const newest = entries.at(-1);
  const summary: TranscriptSummary = {
    steps,
    activity: "",
    activityKind: "",
    last: null,
    idle: !busy && !background,
    replied: false,
    replyAsk: "",
    mtime: newest ? Date.parse(newest.timestamp) || 0 : 0,
    bgCommands: [],
    ...(background ? { background } : {}),
  };

  for (const { item } of entries.toReversed()) {
    // Where the turn began. Another agent's message is recorded as a tool call.
    if (item.type === "user_message" || (item.type === "tool_call" && item.agentMessage)) break;
    if (item.type === "tool_call") {
      Object.assign(summary, { activity: oneLine(describe(item.detail, item.name)), activityKind: "tool" });
      break;
    }
    if (item.type === "reasoning") {
      Object.assign(summary, { activity: thinkingHeading(item.text) || "Thinking", activityKind: "thinking" });
      break;
    }
  }
  if (agent.pendingPermissions?.length) {
    Object.assign(summary, { activity: "Waiting for your permission", activityKind: "tool" });
  }

  if (summary.idle) {
    const error = agent.lastError || (newest?.item.type === "error" ? newest.item.message : "");
    if (error) {
      summary.last = { type: "ERROR_MESSAGE", status: "ERROR", error: oneLine(error, 240) };
    } else if (newest?.item.type === "assistant_message") {
      summary.replied = true;
      summary.replyAsk = replyQuestion(newest.item.text);
    }
  }
  return summary;
}

/** Keeps the engine's view of every member's session current while someone looks at the board. */
export class ActivityReader {
  private readonly reads = new Map<string, { at: number; done: Promise<void> }>();
  private readonly settled = new Set<string>();
  private readonly counts = new Map<string, { epoch: string; seq: number; steps: number }>();

  /** `history` also reads workers that are gone, once, so their step counts stay visible. */
  refresh(paseo: PaseoApi, swarm: Swarm, history: boolean): Promise<void> {
    const key = `${swarm.id}/${history}`;
    const last = this.reads.get(key);
    if (last && Date.now() - last.at < REFRESH_MS) return last.done;
    const done = this.readAll(paseo, swarm, history);
    this.reads.set(key, { at: Date.now(), done });
    return done;
  }

  private async readAll(paseo: PaseoApi, swarm: Swarm, history: boolean) {
    const members = Object.values(swarm.members).filter((member) =>
      member.killed ? history && !this.settled.has(member.conversation_id) : swarm.running || history,
    );
    let changed = false;
    await Promise.all(
      members.map(async (member) => {
        const id = member.conversation_id;
        try {
          const handle = paseo.agents.ref(id);
          const [found, { entries, steps }] = await Promise.all([handle.refresh(), this.readTail(id, handle.timeline)]);
          if (!found) throw new Error("gone");
          setLiveSummary(id, summarize(found.agent, entries, steps));
          const label = modelLabel(found.agent);
          if (!member.killed && member.model !== label) {
            Object.assign(member, { model: label, applied_model: label });
            changed = true;
          }
        } catch {
          // Without a session to read, the board falls back to the roster.
          setLiveSummary(id, null);
        }
        if (member.killed) this.settled.add(id);
      }),
    );
    if (changed) swarm.saveMembers();
  }

  // Live status and board subscriptions can request the same member during a long count.
  private readonly pending = new Map<string, ReturnType<ActivityReader["countSteps"]>>();

  private readTail(id: string, timeline: PaseoAgentTimelineHandle) {
    const pending = this.pending.get(id);
    if (pending) return pending;
    const read = this.countSteps(id, timeline).finally(() => this.pending.delete(id));
    this.pending.set(id, read);
    return read;
  }
  private async countSteps(id: string, timeline: PaseoAgentTimelineHandle) {
    let page = await timeline.refetch({ direction: "tail", limit: TAIL });
    const { entries, epoch } = page;
    const known = this.counts.get(id);
    let steps = 0;
    // Sequence numbers can skip. Count rows in pages so a large history cannot monopolize the plugin connection.
    for (;;) {
      const overlap = known?.epoch === epoch ? page.entries.findIndex((entry) => entry.seqStart === known.seq) : -1;
      if (known && overlap >= 0) {
        steps += known.steps + page.entries.length - overlap - 1;
        break;
      }
      steps += page.entries.length;
      if (!page.hasOlder) break;
      const cursor = page.startCursor;
      if (!cursor) throw new Error("Missing cursor for older swarm activity");
      page = await timeline.refetch({ direction: "before", cursor, limit: COUNT_PAGE });
      if (page.epoch !== epoch || page.staleCursor || page.gap || page.hasOlder && (!page.startCursor || page.startCursor.seq >= cursor.seq)) {
        throw new Error("Swarm activity changed during the count");
      }
    }
    this.counts.set(id, { epoch, seq: entries.at(-1)?.seqStart ?? 0, steps });
    return { entries, steps };
  }
}
