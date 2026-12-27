import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { GoalSnapshot, GoalAssignment, type GoalTask } from "../../shared/team/goal";

const MAX_BYTES = 2_000_000;
const coordinator = (actor: string) => { if (actor !== "coordinator") throw new Error("Only the coordinator controls acceptance and assignments."); };
function conflicts(left: string, right: string) {
  const clean = (value: string) => resolve("/goal-resources", value.replace(/\\/g, "/"));
  const a = clean(left), b = clean(right);
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}
export class GoalState {
  private constructor(readonly file: string) {}
  static create(file: string, goal: string, criteria: string) {
    if (existsSync(file)) throw new Error("Goal state already exists. Read it before starting again.");
    const state = new GoalState(file);
    state.write(GoalSnapshot.parse({ version: 1, revision: 0, goal, criteria, stopped: false, accepted: false, evidence: "", transitions: 0, paused: [], tasks: [], events: [], notice: { revision: 0, messageId: randomUUID(), state: "pending" } }));
    return state;
  }
  static open(file: string) { const state = new GoalState(file); state.read(); return state; }
  read(): GoalSnapshot {
    if (statSync(this.file).size > MAX_BYTES) throw new Error("Goal state exceeds the size limit; work is preserved and blocked.");
    return GoalSnapshot.parse(JSON.parse(readFileSync(this.file, "utf8")));
  }
  private write(state: GoalSnapshot) {
    const data = JSON.stringify(GoalSnapshot.parse(state));
    if (Buffer.byteLength(data) > MAX_BYTES) throw new Error("Goal state exceeds the size limit.");
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const temp = `${this.file}.${randomUUID()}.tmp`;
    const fd = openSync(temp, "wx", 0o600);
    try { writeFileSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
    try { renameSync(temp, this.file); } catch (error) { unlinkSync(temp); throw error; }
  }
  private change(actor: string, action: string, task: string, run: (state: GoalSnapshot) => void, allowStopped = false, safety = false) {
    const state = this.read();
    if (state.stopped && !allowStopped) throw new Error("Goal is stopped. Explicit resume is required.");
    if (state.paused.includes(actor) && !allowStopped && !safety) throw new Error("Caller is paused. Explicit user Resume is required.");
    if (state.accepted && !safety) throw new Error("Goal is accepted. Start a new goal for new work.");
    if (state.transitions >= 120 && !safety) throw new Error("Goal transition budget exhausted. Work is preserved; no more dispatch is allowed.");
    run(state);
    state.revision++; if (!safety) { state.transitions++; state.nudges = 0; }
    if (state.events.length >= 130) state.events.shift();
    state.events.push({ revision: state.revision, action, actor, task });
    this.write(state);
    return state;
  }
  private task(state: GoalSnapshot, id: string, attempt: string) {
    const task = state.tasks.find(task => task.id === id);
    if (!task || task.attempt.id !== attempt) throw new Error("Stale or missing assignment. Read current work; do not execute.");
    return task;
  }
  private runnable(state: GoalSnapshot, task: GoalTask) {
    if (state.paused.includes(task.actor)) throw new Error("Executor is paused; explicit resume is required.");
    if (task.dependencies.some(id => state.tasks.find(other => other.id === id)?.state !== "accepted")) throw new Error("Required dependency is not accepted.");
    const other = state.tasks.find(other => other.id !== task.id && this.reserved(other) && (other.actor === task.actor || other.resources.some(a => task.resources.some(b => conflicts(a, b)))));
    if (other) throw new Error(`Work conflicts with unresolved task ${other.id}. Reconcile it first.`);
  }
  private reserved(task: GoalTask) {
    if (task.state === "accepted") return false;
    return ["queued", "running", "unknown", "paused"].includes(task.state) || !task.attempt.turnEnded;
  }
  assign(actor: string, input: GoalAssignment) {
    coordinator(actor);
    input = GoalAssignment.parse(input);
    if (input.resources.some(resource => resource.split(/[\\/]/).includes("..") || resource.includes("*") || resource === "." || resource === "/")) throw new Error("Resources must be explicit paths without parent traversal or wildcards.");
    const attempt = { id: randomUUID(), actor: input.actor, number: 1, claimed: false, delivery: "pending", messageId: randomUUID(), result: "", evidence: "", turnEnded: false, turnId: null } as const;
    const task = { ...input, state: "queued", attempt, reason: "", acceptance: "", history: [] } as GoalTask;
    this.change(actor, "assign", input.id, state => {
      if (state.tasks.length >= 30 || state.tasks.some(task => task.id === input.id)) throw new Error("Task limit or duplicate task ID. Read current work.");
      if (input.dependencies.includes(input.id) || input.dependencies.some(id => !state.tasks.some(task => task.id === id))) throw new Error("Dependencies must name existing other tasks.");
      if (input.dependencies.some(id => state.tasks.find(task => task.id === id)?.state !== "accepted")) throw new Error("Accept prerequisite outcomes before assigning dependent work. Continue other ready work meanwhile.");
      const active = state.tasks.find(other => this.reserved(other) && (other.actor === task.actor || other.resources.some(a => task.resources.some(b => conflicts(a, b)))));
      if (active) throw new Error(`Work conflicts with unresolved task ${active.id}.`);
      state.tasks.push(task);
    });
    return task;
  }
  claim(actor: string, id: string, attempt: string) {
    const snapshot = this.read();
    if (snapshot.stopped || snapshot.accepted || snapshot.paused.includes(actor)) throw new Error("Goal/executor is stopped, paused or accepted; no work can start.");
    const current = this.task(snapshot, id, attempt);
    if (current.actor !== actor) throw new Error("This assignment belongs to another executor.");
    if (current.attempt.claimed) return { execute: false, reason: "Already claimed. Do not repeat work; reconcile current status." };
    this.change(actor, "claim", id, state => {
      const task = this.task(state, id, attempt); this.runnable(state, task);
      if (task.state !== "queued") throw new Error("Assignment cannot start in this state. Reconcile uncertain delivery first.");
      task.attempt.claimed = true; task.attempt.turnId = state.turns[actor] ?? null; task.state = "running"; task.reason = "";
    });
    return { execute: true, task: this.task(this.read(), id, attempt) };
  }
  report(actor: string, id: string, attempt: string, result: string, evidence: string) {
    this.change(actor, "submit", id, state => {
      const task = this.task(state, id, attempt);
      if (task.actor !== actor || !task.attempt.claimed || task.state !== "running" || state.paused.includes(actor)) throw new Error("A current running claim is required to submit.");
      if (!result.trim() || !evidence.trim()) throw new Error("Result and verification evidence are required.");
      task.attempt.result = result; task.attempt.evidence = evidence; task.state = "submitted";
    });
  }
  accept(actor: string, id: string, attempt: string, evidence: string) {
    coordinator(actor);
    this.change(actor, "accept", id, state => {
      const task = this.task(state, id, attempt);
      if (task.state !== "submitted" || (task.actor !== "coordinator" && !task.attempt.turnEnded) || !evidence.trim()) throw new Error("A submitted result, completed reporting turn and checked evidence are required.");
      task.state = "accepted"; task.acceptance = evidence;
    });
  }
  block(actor: string, id: string, attempt: string, reason: string) {
    this.change(actor, "block", id, state => {
      const task = this.task(state, id, attempt);
      if (task.actor !== actor && actor !== "coordinator") throw new Error("Cannot block another executor's assignment.");
      if (["accepted", "submitted"].includes(task.state) || !reason.trim()) throw new Error("Only unresolved work can be blocked, with a reason.");
      task.state = "blocked"; task.reason = reason;
    });
  }
  delivery(id: string, attempt: string, delivered: boolean) {
    this.change("coordinator", delivered ? "sent" : "delivery-unknown", id, state => {
      const task = this.task(state, id, attempt); task.attempt.delivery = delivered ? "sent" : "unknown";
      if (!delivered && task.state === "queued") { task.state = "unknown"; task.reason = "Delivery acknowledgement missing; inspect existing attempt before retrying."; }
    }, false, true);
  }
  pause(actor: string) {
    const current = this.read();
    if (current.accepted || (current.paused.includes(actor) && !current.tasks.some(task => task.actor === actor && ["queued", "running", "unknown", "submitted", "blocked"].includes(task.state)))) return;
    this.change("coordinator", "pause", "", state => {
      if (!state.paused.includes(actor)) state.paused.push(actor);
      for (const task of state.tasks.filter(task => task.actor === actor && ["queued", "running", "unknown", "submitted", "blocked"].includes(task.state))) { task.state = "paused"; task.reason = "User interrupted or archived this executor. Resume requires explicit authorization."; }
    }, true, true);
  }
  failure(actor: string, reason: string) {
    if (this.read().accepted) return;
    this.change("coordinator", "executor-unavailable", "", state => {
      for (const task of state.tasks.filter(task => task.actor === actor && ["queued", "running", "submitted"].includes(task.state))) {
        task.state = "unknown"; task.reason = reason;
      }
      state.notice = { revision: state.revision + 1, messageId: randomUUID(), state: "pending" };
    }, true, true);
  }
  retry(actor: string, id: string, attempt: string, evidence: string, target: string) {
    coordinator(actor);
    this.change(actor, "retry", id, state => {
      const task = this.task(state, id, attempt);
      if (!["blocked", "submitted"].includes(task.state) || !task.attempt.turnEnded || state.paused.includes(task.actor) || !evidence.trim()) throw new Error("Reconcile unknown/paused/running work first; confirmed ended attempt and safe retry evidence required.");
      if (task.attempt.number >= 3) throw new Error("Task attempt budget exhausted.");
      task.history.push({ ...task.attempt }); task.actor = target;
      task.attempt = { id: randomUUID(), actor: target, number: task.attempt.number + 1, claimed: false, delivery: "pending", messageId: randomUUID(), result: "", evidence: "", turnEnded: false, turnId: null };
      task.state = "queued"; task.reason = evidence; task.acceptance = ""; this.runnable(state, task);
    });
    return this.read().tasks.find(task => task.id === id)!;
  }
  stop() { this.change("coordinator", "stop", "", state => {
    state.stopped = true;
    for (const task of state.tasks.filter(task => task.state !== "accepted")) { task.state = "paused"; task.reason = "Goal stopped; previous attempt must be reconciled before any new execution."; }
  }, true, true); }
  resume(actor: string, evidence: string) {
    coordinator(actor);
    if (!evidence.trim()) throw new Error("Explicit user resume authority is required.");
    this.change(actor, "resume", "", state => {
      state.stopped = false; state.paused = []; state.nudges = 0;
      state.notice = { revision: state.revision + 1, messageId: randomUUID(), state: "pending" };
      for (const task of state.tasks.filter(task => task.state === "paused")) { task.state = "unknown"; task.reason = "Resume authorized; reconcile the previous attempt before new work."; }
    }, true);
  }
  reconcile(actor: string, id: string, attempt: string, evidence: string) {
    coordinator(actor);
    this.change(actor, "reconcile", id, state => {
      const task = this.task(state, id, attempt);
      if (!["unknown", "paused", "running", "queued"].includes(task.state) || state.paused.includes(task.actor) || !evidence.trim()) throw new Error("Resume and evidence that the previous executor/effect is settled are required.");
      task.state = "blocked"; task.reason = evidence;
      task.attempt.turnEnded = true;
    });
  }
  checkReconcile(actor: string, id: string, attempt: string) {
    coordinator(actor);
    const state = this.read();
    if (state.stopped || state.accepted || state.paused.includes(actor)) throw new Error("Goal/coordinator is stopped or paused; user Resume is required.");
    const task = this.task(state, id, attempt);
    if (!["unknown", "paused", "running", "queued"].includes(task.state) || state.paused.includes(task.actor)) throw new Error("Current unresolved assignment required for reconciliation.");
    return task;
  }
  began(actor: string, turnId: string | null) {
    const state = this.read();
    if (state.accepted || state.stopped || state.paused.includes(actor)) return;
    state.turns[actor] = turnId; this.write(state);
  }
  ended(actor: string, outcome: "completed" | "failed" | "canceled", turnId?: string | null) {
    if (this.read().accepted) return;
    const current = this.read();
    if (typeof turnId === "string" && current.turns[actor] !== turnId) return;
    if (outcome === "canceled") { this.pause(actor); return; }
    this.change("coordinator", `turn-${outcome}`, "", state => {
      for (const task of state.tasks.filter(task => task.actor === actor && ["running", "submitted", "blocked"].includes(task.state))) {
        if (typeof turnId === "string" && task.attempt.turnId !== turnId) continue;
        if (turnId === null) { task.state = "unknown"; task.reason = "Turn identity unavailable; completion is not confirmed."; continue; }
        task.attempt.turnEnded = true;
        if (outcome === "completed" && task.state === "submitted") task.attempt.turnEnded = true;
        else { task.state = "blocked"; task.reason = outcome === "failed" ? "Executor failed. Investigate before safe recovery." : "Turn ended without a submitted result. Investigate and resume within the goal."; }
      }
      if (actor === "coordinator" && state.tasks.some(task => ["queued", "running"].includes(task.state) && task.actor !== "coordinator")) return;
      state.notice = { revision: state.revision + 1, messageId: randomUUID(), state: "pending" };
    }, true, true);
  }
  takeNotice() {
    const state = this.read();
    if (!state.notice || state.notice.state !== "pending" || state.stopped || state.paused.includes("coordinator") || state.accepted || state.nudges >= 3) return null;
    const notice = { ...state.notice }; state.notice.state = "unknown"; state.nudges++; this.write(state); return notice;
  }
  noticeSent(messageId: string) {
    const state = this.read(); if (state.notice?.messageId !== messageId) return;
    state.notice.state = "sent"; this.write(state);
  }
  complete(actor: string, evidence: string) {
    coordinator(actor);
    this.change(actor, "complete", "", state => {
      if (state.tasks.some(task => task.state !== "accepted")) throw new Error("Goal has unaccepted work.");
      if (!evidence.trim()) throw new Error("Goal acceptance evidence is required, including inline checks.");
      state.accepted = true; state.evidence = evidence;
    });
  }
  summary() {
    const state = this.read();
    const blocked = state.tasks.filter(task => ["blocked", "unknown", "paused"].includes(task.state));
    return { ...state, state: state.stopped ? "stopped" : state.accepted ? "accepted" : blocked.length || state.transitions >= 120 || state.nudges >= 3 ? "blocked" : "working", acceptedCount: state.tasks.filter(task => task.state === "accepted").length, blockers: blocked.map(task => ({ id: task.id, owner: task.actor, reason: task.reason })) };
  }
}
