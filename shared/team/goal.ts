import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const GOAL_KEY = "morphise.goal.id";
export const GOAL_MEMBER_KEY = "morphise.goal.member";
export const GOAL_ROOT = "goals";
const text = z.string().trim().min(1).max(8000);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const GoalAssignment = z.object({ id, title: text, actor: z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/), criteria: text, resources: z.array(z.string().min(1).max(500)).max(30), dependencies: z.array(id).max(30) }).strict();
export const GoalAttempt = z.object({ id, actor: id, number: z.number().int().min(1).max(3), claimed: z.boolean(), delivery: z.enum(["pending", "sent", "unknown"]), messageId: id, result: z.string().max(8000), evidence: z.string().max(8000), turnEnded: z.boolean().default(false), turnId: z.string().nullable().default(null) }).strict();
export const GoalTask = GoalAssignment.extend({ state: z.enum(["queued", "running", "submitted", "accepted", "blocked", "unknown", "paused"]), attempt: GoalAttempt, reason: z.string().max(8000), acceptance: z.string().max(8000), history: z.array(GoalAttempt).max(2) }).strict();
export const GoalSnapshot = z.object({ version: z.literal(1), revision: z.number().int().nonnegative(), goal: text, criteria: text, stopped: z.boolean(), accepted: z.boolean(), evidence: z.string().max(8000), transitions: z.number().int().min(0).max(120), paused: z.array(id).max(6), tasks: z.array(GoalTask).max(30), events: z.array(z.object({ revision: z.number().int(), action: z.string().max(80), actor: id, task: z.string().max(128) }).strict()).max(130), notice: z.object({ revision: z.number().int(), messageId: id, state: z.enum(["pending", "sent", "unknown"]) }).nullable().default(null), nudges: z.number().int().min(0).max(3).default(0), turns: z.record(z.string(), z.string().nullable()).default({}) }).strict();
export type GoalSnapshot = z.infer<typeof GoalSnapshot>;
export type GoalTask = z.infer<typeof GoalTask>;
export type GoalAssignment = z.infer<typeof GoalAssignment>;
export const goalSummary = defineRpc({ name: "team.goal-summary", input: z.object({ agentId: id }), output: z.object({ status: z.enum(["ready", "absent", "error"]), error: z.string(), goal: GoalSnapshot.nullable() }) });
export const startGoal = defineRpc({ name: "team.goal-start", input: z.object({ agentId: id, goal: text, criteria: text }), output: z.object({ started: z.boolean() }) });
export const stopGoal = defineRpc({ name: "team.goal-stop", input: z.object({ agentId: id }), output: z.object({ stopped: z.boolean() }) });
export const resumeGoal = defineRpc({ name: "team.goal-resume", input: z.object({ agentId: id }), output: z.object({ resumed: z.boolean() }) });
