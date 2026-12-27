# Default goal-driven swarms and task-first controls

Date: 2026-12-27 12:52
Status: implementation verified; release pending. Minimal session, autonomous execution.
Base: f8faf692a2f81618721172affc58f816c4316b90. Branch default-goal-swarms.

## Goal

Every new swarm uses the released goal-driven runtime. Existing active legacy teams/splits remain on their original runtime with unchanged history. Improve Work so goal, confirmed progress, blocker, owner and next action are visible without expanding every evidence field. No Misa work or existing-session migration.

## Current facts

`team.start`, `team.start-new`, `swarm.start-board` and `swarm.start` still start legacy execution. `/morphise-swarm` calls the first two. `/morphise-goal` separately starts goal mode. Goal Activities already use Work, but composer/header/workspace chrome polls the legacy summary and can miss goal mode. Work currently expands all evidence. [verified: server/team/index.server.ts:69-114; server/activities.register.ts:57; client/team/start.tsx:46-80; client/team/index.client.tsx; client/team/chrome.tsx:522-567; client/team/GoalWork.tsx]

## Settled direction

Retain one admission owner for new runs in team registration. Route new requests from every existing start path into goals. Preserve active legacy continuation; no automatic migration. Preserve RPC input/output shapes where possible and never alter a model tool definition under an active name. Approved proposal criteria come from its explicit done conditions and boundaries; plain command criteria use the actual requested outcome plus evidence, not invented scope. Optional `goal | criteria` remains supported, not required for the normal command.

New/draft session creation supports goal metadata and snapshot before first send; failure retains recoverable state, not destructive cleanup. Fixed-split Start becomes the same approved goal flow, not a second worker launcher. Remove misleading new-run worktree controls rather than silently ignore them. Existing split finish/history remains.

Add an optional goal summary projection to the existing batch result, with explicit backend, goal state, accepted/total counts, next action and read error. All affected consumers parse compatible fields. Goal errors never masquerade as no swarm or stale accepted progress. Chrome links to the common connected panel, which selects Work versus legacy board using actual metadata. Status expresses outcomes, not working/waiting agents.

UI: compact goal header and state, current action/blocker, unresolved task rows first, accepted work collapsed by default. Task details disclose criteria/result/check/evidence/attempt and history. Clear loading, absent, error/stale, paused and completed states; safe Stop/Resume with no double submission and explicit ownership. Keep provider permissions and no-exactly-once limit. WCAG 2.2 AA checks for changed controls, keyboard, 320px reflow, light/dark and error states. Existing token/style system; no dependencies or decorative dashboard.

## Parts

1. Admission regressions and routing (commands, draft, approved board/fixed split), active legacy preservation, duplicate/changed proposal checks.
2. Outcome summary projection and Work routing across chrome/Activities, explicit error handling.
3. Task-first UI, progressive disclosure and safe controls; browser tests and render inspection.
4. Fresh review, full suite, TypeScript, bridge coexistence, disposable real-provider smoke of goal claim/submit/accept/recovery before default release.

Expected files: runtime.ts, index.server.ts, server/swarm.ts, client/team/start.tsx, client/team/GoalWork.tsx, chrome.tsx, components/SwarmPanel.tsx, shared/team/contracts.ts, goal.ts, client/activities-panel.tsx, tests/team and relevant fixtures/docs. Additions named only when needed. No new datastore/schema migration, no legacy data rewrite.

## Safety and rollback

Admission preserves approval/model/mode checks and claims proposals before paid launch. Canonical goal state and tool names unchanged unless a tested compatible addition is required. No legacy active turn is restarted. Corrupt state visible and mutation blocked. Roll back new admission only with a goal-capable controller/reader; v0.223.x is not safe for new sessions. Plugin update deferred if it would reload active swarm hooks; publish checked source without claiming installed verification. Real smoke may use an isolated test daemon/home or approved plugin copy rather than disturb active work.

## Verification

Red/green at actual registered start handlers. One approved proposal cannot launch twice or select different runtimes through old endpoints. Mixed legacy/goal both tool orders remain valid. Browser verifies concise blocker, accepted count, details, loading/errors, no overflow and controls. Live smoke must use real turn IDs and prove submission -> terminal worker turn -> coordinator acceptance, plus a recoverable interruption in a disposable run. No measured efficiency claim or native-device proof from browser tests.

## Cost and limits

Estimate assumption 1-3 engineer-days, largest unknown live isolated smoke setup. Cut cosmetic extras first, not admission/authority/error tests. No paid benchmark matrix. Existing sessions and Misa excluded. Publish release after checks; install only if safe for existing sessions. No force stop/restart of user agents.

## Independent check

One fresh-reader pass found four blocking edge cases. Applied, not re-checked by a second reader: draft delivery-acknowledgment failure could create a second coordinator; cached accepted progress survived transport failure; multi-run menu invalidation omitted outcomes; legacy continuation opened the goal-only panel. Fixes belong to draft admission, the status store, menu signature and the common panel entry. Regressions cover uncertain delivery reuse, changed draft rejection, outcome-only menu changes, disconnect and reconnect. Browser coverage preserves historical fixed-split readers while removing the new-run fork.

## Changes made

Default admission and task-first Work implemented. The draft tab supplies an optional stable request identity; goal admission derives its coordinator ID from the workspace and request, preserving one snapshot/initial delivery across retries. Older clients without that optional input retain the old call shape. No existing goal snapshot schema or model-tool contract changed.

Decision: route command completion to the common Swarm panel, because it selects legacy board or goal Work from actual metadata. Goal chrome projects acceptance and marks transport failures unknown, clearing accepted counts until a successful refresh.

Real-provider smoke used a separate temporary Paseo 0.22.4 home on loopback port 18777, with no reload of the normal daemon. The real worker claimed exact attempt af3ab6c7-312a-4b41-97d0-4b3dd7a9f8f5, submitted result 4 with arithmetic evidence and ended reporting turn 52192532-89df-45ec-a2b2-e21db3d57fc4. The coordinator accepted that attempt and completed the goal. Accepted state survived disposable daemon restart. Evidence: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/default-goal-smoke-evidence.json. This proves one real-provider path and accepted-state restart, not in-flight crash recovery or efficiency gains.

## Approved actions

- [ ] Commit the task changes on default-goal-swarms; push that feature branch and open its pull request.
- [ ] Merge the pull request from default-goal-swarms into main after the final checks. Repository workflows, deployment records and hooks returned empty; Pages is disabled. No shared runtime install is included.
- [ ] Publish this repository's v0.225.0 release after checks and merge, under the task's ship direction. Never update the shared running installation while active-run safety is unresolved.

## Run state

| Part | Status | Proof | Notes |
| --- | --- | --- | --- |
| New admission and legacy compatibility | passing | Full suite: 2787 passed, 36 skipped | Includes draft retry and registered admission regressions |
| Status and shared navigation | passing | Full suite: 2787 passed, 36 skipped | Includes outcome-only menu, disconnect and reconnect |
| Task-first Work | passing | Full suite: 2787 passed, 36 skipped | Includes 40 Work browser cases, Activities and legacy panel |
| Review and live verification | passing | Real-provider accepted snapshot read after restart; full suite passed | Fresh-reader fixes applied and affected tests passed |

### Steering

None.

### Run log

- Test-browser host fixtures must export the actual useAgent hook required by the connected panel.
- The combined task-state screenshot is synthetic fixture data, not a live user swarm.
- The shell background deadline ended the first disposable daemon; restarted only that home and verified accepted state. No claim of in-flight recovery from that interruption.
- Browser failures after launch changes came from obsolete fixed-split controls in fixtures. Historical rendering is now seeded independently of a removed launch button.
- The first full-suite attempt was terminated by the 120-second shell deadline (exit 143). A separate final run uses a 30-minute deadline; no partial run is counted as a pass.
- VERIFY: ran `npm run typecheck`: PASS (exit 0), final source after shared-worktree state removal. Log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/default-goal-types-release.log.
- VERIFY: ran `npm test -- tests/team/default-goal-start.test.ts tests/team/chrome-goal.test.ts`: PASS (exit 0; 17 passed). Log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/default-goal-new-final.log.
- VERIFY: ran `git diff --check`: PASS (exit 0).
- Disposable smoke daemon stopped through its exact temporary home with no force. Shared daemon and installed Morphise were not reloaded.
- VERIFY: ran `MORPHISE_UI_RUNTIME=/tmp/morphise-parity1226/ui PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers MORPHISE_OPENCODE_BRIDGE=/Users/monarchmaisuriya/.config/opencode/plugins/paseo-managed-bridge/server.js npm test -- --no-file-parallelism`: PASS (exit 0; 395 test files passed, 4 skipped; 2787 tests passed, 36 skipped; 295.10 seconds). Log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/default-goal-full-release.log.

## Parked

Live installation safety must be established; no blanket authority to interrupt active sessions. No public artifact upload or unrelated changes.
