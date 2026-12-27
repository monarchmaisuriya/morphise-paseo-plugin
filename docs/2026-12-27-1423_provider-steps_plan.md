# Provider-independent task publication

Status: research/plan, autonomous scoped repair. Session mode minimal. Full because model tool and timeline contracts change.
Base: 6e1567b4d8329145085142cd30ee8c88c69868ba. Branch provider-independent-steps.

## Task brief

Goal: agents using any provider that accepts Paseo plugin tools can maintain Steps through one provider-neutral publication tool. Session-open and provider changes must receive the same contract. Providers or policies that cannot deliver it are explicitly unsupported rather than silently retaining old progress.

Done means: bounded schema; caller-only writes; exact request attribution; full replacement including empty and cancelled; unavailable/blocked support visible; native task compatibility retained; existing task UI/currentness works; unit/integration/browser/full suite/typecheck; real isolated Codex and OpenCode publication smoke when installed providers can run; fresh review. Do not claim all real providers tested when only capability-driven fixtures were tested.

Scope: plan-tools owner, shared step publication contract/parser and brief provenance, client status/row consumer, index registration, tests/docs. No paid broad provider matrix, no provider config changes, no active-chat reload, no daemon restart, no task inference from prose. Existing goal runs keep goal Work authoritative; no parallel task manager.

Approved: local source/tests/docs, feature branch commit/push/draft PR. Merge/release/install not yet authorized for this new task, park at end. Isolated local test daemon and disposable test chats only, no mutation of user agents.

## Current facts and RCA

Claude-only environment and creation-time instruction setup excludes Codex/OpenCode. Existing parser accepts native snapshots, but cannot create absent source events. The inspected current chat has no task publication in its Codex/current OpenCode spans. See prior RCA /Users/monarchmaisuriya/Experiment/morphise-clear-steps/docs/2026-12-27-1421_provider-task-publication_rca.md. [verified: server/plan-tools.ts:44-65; index.server.ts:146-148]

Paseo supplies capability flags tools, disabledTools and appendSystemPrompt at every open. Tool definitions receive caller agent and SDK; timeline.append accepts own plugin rows, used already by turn recap. [verified: node_modules/@getpaseo/plugin/dist/server/lifecycle.d.ts:130-176; agent-tools.d.ts:5-29; server/turn-recap.ts:44-54]

The existing steps-card version 1 renderer reads data.steps. Additive data fields are stripped by its Zod reader. Shared readSteps currently ignores plugin rows. [verified: client/steps-card.tsx:347-367; shared/steps.ts:19-39]

## Research / options

| Option | Native-tool guidance per provider | Shared publication tool |
| --- | --- | --- |
| Mechanism | Tell each agent to use its native planning API | Same narrow tool via existing Paseo tool delivery |
| Evidence | OpenCode 2.5.1 native todo is feature-gated; native formats differ | Installed SDK exposes caller-scoped tools and own timeline append |
| Gives up | Provider parity, unknown tools and switches remain fragile | Cannot force a model to call a tool; still agent-reported |
| Cost | Smaller happy path, unbounded provider adapters | Bounded shared module, one stable schema |
| Failure | Tool absent/disabled or no native normalization | tools:false/policy blocked must surface explicitly |
| Completeness | 5/10 | 9/10 for tool-capable providers |

Decision: shared tool at the publication owner, no new service/datastore. Reuse existing timeline, parser, Activities refresh and renderer. Preserve native readers for older history; guide tool-capable sessions to one primary publisher. Existing Claude env compatibility may stay, but remove new Claude-only persistent task instructions in favor of open-time shared guidance. No silent native fallback when shared tool is policy-blocked.

Sources: versioned Paseo 0.22.4 packages/client/src/index.ts, packages/plugin/src/server/agent-tools.ts and lifecycle contracts; installed 0.22.0 SDK declarations; local recap/task readers; OpenCode 2.5.1 packages/core/src/tool/plugin/todo.ts and app/src/session/composer/todos.ts. Official plugin docs https://paseo.sh/docs/reference/plugins.md checked but unversioned: installed declarations govern exact signatures. Research bounded to local contracts and existing primary evidence; no new framework/vendor choice. Five primary code areas, source checks reproducible by these paths/tags.

## Design

New stable tool name (proposed): morphise_steps_update. Strict input: full steps list, max 100 tasks, each nonempty text <=1000 chars and pending/in_progress/completed/cancelled. Empty explicitly clears. No agentId/path/provider or arbitrary data arguments. Writes only caller agent's plugin timeline, kind steps-card version1 (existing renderer) with steps and original request identity/time. One request per publication, no free-form completion inference. Descriptions instruct to publish a list for multi-step work, update statuses, keep full list, never use a completed task as independent verification.

The publisher resolves the latest user/agent message in the active turn with a bounded whole-turn tail; missing identity or ambiguous active turn fails visibly without append. Preserve origin identity in plugin data so a late publish cannot become the next request's plan. Empty and idempotent duplicate snapshots remain safe; no external work dispatched. Callers cannot choose another agent. Native task snapshots remain supported.

At interactive session open: read profile, exclude background/title/brief helpers and goal-mode sessions, check actual capabilities and disabled policy. Attach only when deliverable. Append instructions only if supported; tool description carries workflow for providers ignoring appended prompts. Record current support state by agent, bounded cleanup on archive/dispose; expose a small read-only RPC for UI unknown/available/unavailable with reason. No metadata write while opening. Each new open replaces support state, so provider switch updates it. Goal tools unchanged.

Shared parser recognizes only Morphise plugin namespace/kind/version and validated data, never arbitrary plugin content. Brief provenance uses publication's recorded request rather than row position for these rows. Match native/own entries consistently for task failure association; never transfer a task to a later prompt. Client subscribes via existing readSteps recognition and renderer; no new UI dashboard. Empty UI can report unavailable publisher with precise reason; unknown capability stays unknown, not available.

Contracts: new tool name stable, no edits to live legacy tool names. New plugin data optional fields compatible with existing renderer. Shared support RPC additive. Cancellation already supported. No persisted schema migration, source timeline append only from explicit task tool invocation. Rollback preserves plugin steps-card readability in goal-capable versions; older versions cannot create shared updates but can render data.steps.

## Safety, costs, edge cases

No new auth or permission authority; actual disabledTools and tools:false respected. Tool rechecks profile and current agent/request before publishing; background/helper caller rejected. Errors propagate, no fallback default. Input over limit/unknown status rejected. Subscription cleanup releases state; capability cache unknown after plugin restart until session next opens. Existing sessions pick up open hooks at next normal open; never interrupt active turns for rollout.

Estimate assumption: shared contract/publisher 1-3h, readers/status 1-2h, isolated smoke/review 1-3h. Biggest uncertainty is installed provider/tool delivery. Cut cosmetic status extras, not capability/security/request tests. Limits chosen for small task lists, 100 tasks/1000 chars max (~100KB before envelope); no hard provider-cost claim.

Success metric: isolated real Codex/OpenCode sessions publish at least pending -> completed -> clear through same tool; guardrail zero writes to another caller, no disabled tool attachment, no user-agent reload. Check before completion. Other providers: capability matrix tested with dummy IDs, runtime coverage explicitly bounded. No flag or production action; this is local plugin repair. Native screen reader validation n/a: one text status only, existing theme/controls. Browser read/status/error/reconnect checks. Fresh review before release.

## Parts

1. Failing-first shared plugin snapshot parser and caller-scoped publisher; read-only support contract; hook capability matrix.
2. Register open-time publisher, remove Claude-only instruction owner, support status UI and request provenance. Integration tests through actual hooks/tool/brief reader.
3. Isolated provider smoke, full regression/typecheck, independent review/fix, final checks and report.

Files expected: server/plan-tools.ts/tests, new server/step-publication.ts/tests and shared/step-publication.ts, shared/steps.ts, shared/chat-brief.ts, index.server.ts, shared/tool-policy.ts, client/activities-panel.tsx, client/steps-card.tsx only if shared renderer schema needed, README/tests. New files are proposed, not claims of existing code.

## Acceptance

- Each tool-capable provider receives exactly the same contract across create/resume/refresh/import; disabled/unsupported receives none and visible reason.
- Full snapshots replace; empty clears; cancellation distinct; native history preserved; unknown plugin rejected.
- Caller A cannot write B; missing/current request identity fails; stale publication remains attributed to original request and cannot label next request current.
- Turn helpers/background/goal-mode exclusions hold; no agent reload or new permissions.
- Real Codex/OpenCode publication and clear observed or obstacle explicitly reported, never substituted with synthetic proof.

## Independent check

Independent plan findings applied: latest active prompt alone is not invocation identity. The stable tool now has read/update actions; read returns current request_id, update requires that exact token and rejects mismatch. Stored original source identity prevents check/append races from relabeling work as a later request. This is explicit request-token binding, not a claim of host-provided originating-turn identity. A malicious or mistaken agent can still report incorrect task status; it remains agent-reported, caller-scoped data.

Blocked/unknown support is shown beside current and historical nonempty lists as well as empty state. Same disposable chat OpenCode -> Codex switch is included in live smoke. Exact declaration sources: installed @getpaseo/plugin 0.22.0 server/agent-tools.d.ts and lifecycle.d.ts; versioned implementation https://github.com/getpaseo/paseo/blob/v0.22.4/packages/plugin/src/server/agent-tools.ts and https://github.com/getpaseo/paseo/blob/v0.22.4/packages/client/src/index.ts; native feature gate https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/tool/plugin/todo.ts. Unversioned docs are directional only. Findings applied, not re-checked by another plan reader.

## Run state

| Part | Status | Proof |
| --- | --- | --- |
| Publication contract | passing | Shared parser, request token, caller-only/schema tests pass |
| Wiring and consumers | passing | Hook capability matrix, unsupported UI browser and TypeScript pass |
| Runtime/review/final checks | passing | Real switch smoke passed; final post-review full suite 2813 passed, 36 skipped |

Steering: none.

## Decisions / changes

One timeline-backed publisher; no second task datastore. Actual session capabilities, not provider-name assumptions, decide support.

First parser/source regression failed on old code and passes with own-namespace validated plugin parsing. Capability fixtures pass for Claude/Codex/OpenCode/Copilot/Pi/Mistral/custom names, blocked tools and background/goal exclusions. Unit publisher test covers read token, pending/completed/clear, implicit caller and stale-token rejection.

Real OpenCode session on separate loopback daemon 18778 published pending then completed snapshots through the shared tool. Same chat switched to Codex through public switchAgentProvider API. Each normal permission for the exact Steps tool was approved only for that disposable test. Codex published pending, completed and empty snapshots. Final Activities brief has steps:[] and source request ID equal to latest request ID. Evidence: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/provider-steps-live-final.json and provider-steps-live-final-brief.json. No broad auto-approval or user-agent reload.

Independent code review: failure association could cross requests with reused task text; a rejected settings read could fail optional session-open setup. Both findings independently confirmed, reproduced red, fixed and green. Failure association clears at prompts and requires matching publication source. Open-time settings errors produce unavailable support and leave session opening usable. Tool execution still fails visibly when required settings cannot be checked. Applied and tested, not re-reviewed by another code reader.

The disposable smoke daemon was stopped through its exact temporary home, without force. The normal daemon and active user chats were untouched.

VERIFY: ran `MORPHISE_UI_RUNTIME=/tmp/morphise-parity1226/ui PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers MORPHISE_OPENCODE_BRIDGE=/Users/monarchmaisuriya/.config/opencode/plugins/paseo-managed-bridge/server.js npm test -- --no-file-parallelism`: PASS (exit 0; 400 test files passed, 4 skipped; 2813 tests passed, 36 skipped; 295.69 seconds). Final post-review log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/provider-steps-full-reviewed.log.

VERIFY: ran `npm run typecheck`: PASS (exit 0), provider-steps-types-reviewed.log in the same evidence folder. Release and install remain separate from implementation verification.

## Parked

None. Approved closing actions: merge PR #296 into main, publish v0.226.0 at its merge commit, update the existing local morphise plugin to v0.226.0. Do not reload active chats as a verification shortcut. No daemon restart.
