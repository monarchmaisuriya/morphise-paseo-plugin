# Autonomous goal-driven swarms: first useful release

Date: 2026-12-27 11:47
Status: implementation and release checks complete; publication pending. Session mode minimal; execution mode autonomous.
Base: befc8b09764e3ccb40ac8969f111c5218a1b3786. Branch goal-driven-swarms. Worktree /Users/monarchmaisuriya/Experiment/morphise-goal-driven-swarms. Prior research and trial remain in /Users/monarchmaisuriya/Experiment/morphise-swarm-tool-contracts/docs/2026-12-27-1033_efficient-fail-safe-swarms_plan.md and 2026-12-27-1133_autonomous-swarm-trial.md.

## Goal and approved actions

Implement and ship the first useful slice, not a general workflow engine. Human provides goal, constraints and authority; coordinator does short work inline, delegates worthwhile independent work, reuses workers and validates results. Ordinary failure investigation does not need repeated human “continue”. Block only on actual authority, unavailable essential information, unresolved effects or exhausted safe recovery. Keep permissions, history and legacy active swarms intact. Never claim idle or submitted work is accepted. No Misa work.

Approved: isolated worktree; source/tests/docs changes, commit/push task branch, PR/release for this plugin. Local installation and disposable smoke test only after the release is checked and no production deployment is involved. Existing swarm agents are never stopped, reloaded, reassigned or migrated. No production writes, bridge edits or permission relaxation. If release update would interrupt existing active sessions, park installation rather than silently perform it.

## Verified source and trial basis

Current runtime owns member identity, provider inheritance, same workspace placement, max five workers, queued delivery and board persistence. [verified: server/team/runtime.ts:128-137,329-408,550-605; server/team/launch.ts]

Trial reproduced lost individual stop state after restart, pre-send counters suppressing unsent work, repeated sends after fake-host acknowledgement loss and old loader accepting an unknown version. These are actual-code/dummy-host observations, not live provider failures. Snapshot child-process probes retained old state before rename and complete new state after rename; power loss is not established. Installed host supports messageId, but may redeliver interrupted dispatch after history failure. Therefore work-start claims and persistent unknowns are needed; exactly-once external effects are not promised.

## Implementation contract

Reuse SwarmRuntime for sessions and member checks. Add a configured goal-driven runtime at a separate teams-goals root and distinct metadata keys. Legacy runtime rejects starting any session already marked goal-driven; goal mode rejects takeover of a legacy member. This is a compatible control layer, not a promise old binaries are safe rollback executors.

One strict versioned goal snapshot owns goal, criteria, tasks, current attempts, results, acceptance, paused actors, limits and durable events. Board/roster remain history and session identity, not task acceptance authority. Atomic write: exclusive temporary file, file sync, rename; mark storage errors and fail mutation, never return an empty run. Bound file size, tasks, attempts and text. Mutations are single-process synchronous state transitions with revision/attempt checks. Separate namespace is not alone sufficient to protect sessions; admission checks are tested.

New names, no schema changes under live legacy names: coordinator goal management; worker assignment/claim/report; read-only goal status; task-bound discussion only if needed. Exact names centralized with policies. Coordinator may read worker tools only through its own authorized assignment; worker never accepts, schedules, resolves unknown or changes criteria. Every handler rechecks actual membership, not copied metadata.

Task states: queued, running, submitted, accepted, blocked, unknown, paused. A task has stable ID, requested outcome, criteria, dependencies and declared resources; current attempt has stable ID, actor, generation, durable claim, delivery and result. No automatic reassignment while an old worker may still write. Coordinator records evidence-based acceptance; result required first. Independent checks are required only when the goal's criteria/policy demand them. Completion requires at least explicit goal evidence and all required tasks accepted, no live/pending/unknown attempts. No release/install claims inferred from source results.

Persist pending dispatch before host creation/send; use stable message IDs and task context. Claim is an executable server transition: first claim begins work; repeated claims return no new execution authority. Lost claim response remains unknown and must be reconciled by coordinator, not retried with a new attempt. A queued/unknown prompt does not authorize work without claim. These controls fence state, not arbitrary effects already underway.

Persist individual pause before cancellation handling and honor it even after restart. No automatic replay of running/pending/unknown attempts on restart. Surface them as requiring reconciliation; continue unrelated ready work. Retry/reassign only after explicit safe recovery decision with evidence and remaining cumulative attempt budget. Default limits: 3 attempts/task, 30 tasks/run, 120 task transitions/run and existing five workers. Limits cannot silently reset; invalid/zero/negative limits rejected. No hard dollar cap promised. Worker failed/canceled turn cannot accept a task. A result wakes coordinator once with compact task evidence; ordinary messages/acknowledgements do not wake every agent.

One Work view shows goal state, blockers/next actor, task owner/status/evidence, accepted count. Existing team board remains for legacy runs. New-mode start is explicit and discoverable; legacy start stays compatible. Other summaries either use the goal summary or label legacy scope; no false new-mode Done. Human decisions are initially handled in coordinator conversation plus existing host permissions; no new generic approval system.

## Parts

1. Strict snapshot and transition tests (red before green), persistence/fault/role/attempt/limit cases.
2. Existing runtime integration, role-specific tools/protocol, new-mode admission and hook tests. Pending spawn/send failures remain unknown and visible.
3. Work panel and start entry, concise status across exposed new-mode surfaces, browser fixture and accessibility checks.
4. Full suite, TypeScript, real bridge compatibility, fresh review, release checks. Actual provider smoke only approved disposable target and no Misa/active-run mutation.

Expected files: new shared/team/goal.ts, server/team/goal-state.ts, server/team/goal-tools.ts, client/team/GoalWork.tsx; runtime.ts, index.server.ts, shared/team/{identity,tool-names,control}.ts, shared/tool-policy.ts, client/team/{start,index.client}.tsx; new tests/team/goal-*.test.ts; README/CHANGELOG/version files. File list may be refined within the confirmed first slice, with changes logged here.

## Verification and release gates

Given duplicate/stale/forged request, deny authority. Given blocked/paused/unknown work, do not mark goal accepted. Given independent ready work and conflict-free resources, permit dispatch without new user permission. Given restart, keep individual stop and attempts used; do not automatically send unknown work. Given malformed state, status shows error and admission fails. Given old/new sessions same location, tools retain stable distinct definitions. Given legacy session, all old behavior stays unchanged.

Test fixtures use no live data. Full suite and typecheck required. No claim of measured token savings or universal production reliability. Initial release is opt-in new runs; UI calls it goal-driven. Outcome evaluation remains future work, not mandatory 18 paid runs before basic correctness. Human comprehension verified by proposed Work layout and browser test; actual cold-reader timing not claimed.

## Cost, risks and rollback

Estimate assumption first slice 4-8 engineer-days; no evidence for exact elapsed time. Biggest risk is session/attempt uncertainty across creation. Stop rather than replace an unconfirmed writer. Cut cross-surface polish before safety, complete the Work path first. No new database/service/framework.

Rollback: disable new-run admission and preserve compatible reader/control. Never downgrade active new-mode sessions into legacy control; compatible release required. Retain new records/history, no destructive migration. Existing legacy runtime and data unmodified. Provider turns and external effects cannot be undone by rollback.

## Independent check

Independent contract review required immutable criteria, explicit goal runtime seams, disk-first mutation, durable notification identity and reporting-turn completion. Implemented all five. Goal criteria cannot be amended by model tools; material scope changes start a new run. New-mode restore does not replay old wakes, board posting and legacy stalls do not execute goal work. Snapshot mutation rereads disk and publishes only after write/sync/rename. Notifications persist IDs and unknown state. Worker submission waits exact reporting-turn completion; stale turn IDs cannot settle current work.

Focused implementation review found paused coordinator mutation, early resource release, stranded new retry actor, Stop/Resume old claims and missing creation recovery. Fixed with common pause checks, reservations until attempt ends, shared executor preparation, stop fences and explicit reconciliation. Added regressions.

Final fresh diff review found Resume after stopped reopen lacked tools, initial metadata failure lacked recovery UI, and retry failed to inspect previous background work. Fixed all three; focused regressions pass, recheck pending. No claim of arbitrary external-effect exactly-once safety. Declared resources are coordination guards, not filesystem sandboxing.

Final recheck: no remaining blocker among those three; 55 focused hook/runtime tests pass. Release full suite after final code changes: 393 files passed, 4 skipped; 2736 tests passed, 36 skipped; 267.84 seconds. TypeScript and diff checks pass. Browser 320/700 blocked, accepted, unknown fixtures pass. Real OpenCode bridge contract coexistence runs in the suite. No paid provider startup was run for the new goal mode; actual model adherence and token savings are not claimed.

## Changes made

Worktree created from latest fetched main. node_modules linked from existing tooling. Added shared goal schema/RPCs, atomic snapshot state machine, distinct role tools and short protocol, goal runtime mode isolated by root+metadata, opt-in slash command and Goal Work panel. Goal chats use the same Work panel in Activities instead of legacy chat-turn completion. Legacy active swarms keep their existing path.

Safety bounds: 30 tasks, 3 attempts/task, 120 work transitions, 3 coordinator nudges without progress, 2 MB snapshot. Safety stop is permitted after budget exhaustion. Snapshot retains current evidence and prior attempts; transition log is bounded. No power-loss/disk-hardware guarantee or hard dollar cap. Goal workers require a claim; accepted tasks cannot be mutated and unknown claims cannot execute. Human Resume is an explicit RPC/UI action, not an agent tool.

Tests: new goal-state, goal-runtime, goal-hooks, goal-persistence and goal-work.browser tests; existing factory/bridge tests include new coordinator/worker definitions alongside legacy. Browser fixtures at 320/700 passed blocked, accepted and unknown-over-stale states; no overflow/page errors. First full suite passed before later hardening, so not final release evidence. A mid-edit run exposed confirmed-absent retry guard, fixed and focused tests passed; final full suite running. No live provider, plugin reload or Misa action during implementation.

## Parked / open

Installed update safety and exact disposable real smoke target to be established before any reload. No permission to inspect existing private boards, recordings or credentials. Existing uncommitted research notes in previous worktree remain untouched.
