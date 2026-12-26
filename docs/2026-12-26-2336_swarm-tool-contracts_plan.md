# Stable swarm tool contracts

Date: 2026-12-26 23:36
Status: approved; full because tool names and worker permissions are involved.
Branch: fix-swarm-tool-contracts, based on origin/main ade6606820befd45760db1c507616a5ee9d4126f.

## Context and verified diagnosis

OpenCode 2.5.1 and Paseo 0.22.4 are installed. Four bridge bind failures explicitly name conflicting paseo_swarm definitions. Coordinator and worker tools currently share that name but differ in description and schema. [verified: installed tools.ts:20-53; opencode.log:154491-154493,157569-157571]

The installed bridge keys state by location, compares definitions, refuses replacement when an active session uses the name, and installs definitions before storing a new binding. [verified: /Users/monarchmaisuriya/.config/opencode/plugins/paseo-managed-bridge/state.mjs:3-10; server.js:7055-7065,7140-7149,7213-7224]

Broken invariant: one tool name must identify one stable definition across simultaneously bound sessions. Transport advice is secondary; bridge restrictions are correct and remain unchanged.

## Goals and non-goals

Coordinator and workers coexist at the same location with distinct tool contracts. Worker management operations remain denied. Success: both bind orders, repeated binds, reload/cleanup, identity checks and board messages pass. Guardrail: zero worker management actions succeed. Local verification date: 2026-12-26.

No bridge edits, network/config changes, Misa launch, unrelated error-reporting changes or edits to managed installation files. Real installation/reload requires separate approval.

## Current implementation

server/team/index.server.ts chooses tools by role at agent opening. server/team/tools.ts defines both contracts. runtime.ts uses one capability-name list for both roles. protocol.ts tells workers to call the conflicting name. shared/tool-policy.ts and server/team/activity.ts enumerate known tool names. tests/team contains runtime, board and registration tests.

Management checks: add and kill reject non-coordinators in runtime.ts:333,414; setPlan rejects workers at :422; stop rejects workers in tools.ts:76. Membership checks use actual agent identity, not copied metadata. Preserve all checks.

## Options and decision

| Aspect | Separate worker status name | One widened common schema |
| --- | --- | --- |
| Mechanism | Worker gets paseo_swarm_status, coordinator keeps paseo_swarm | Both roles receive management actions |
| Restriction | Status-only worker schema remains | Worker schema exposes disallowed operations |
| Risk | Update name consumers together | Weakens tool surface and risks missed execution checks |
| Decision | Chosen | Rejected |

Approved direction: distinct stable names. Add one shared name selector used by definitions, policy and capability checks. Keep board definitions identical across roles. Preserve coordinator name so existing coordinator bindings stay compatible.

## Design and scope

Expected files: new shared/team/tool-names.ts; server/team/{tools,runtime,protocol,activity}.ts; shared/tool-policy.ts; tests/team/{swarm,integration,board}.test.ts; new tests/team/tool-contracts.test.ts; README.md; CHANGELOG.md. Optional new tests/team/opencode-bridge.test.ts executes the installed bridge only when its path is explicitly supplied. Installed code is read-only; plugin context and HTTP boundary are synthetic.

One part: red contract tests, implementation, permissions and bridge verification, full suite. Walking skeleton n/a: existing tool-injection path; no new service. Estimated 0.5-2 hours, assumption: real startup environment is available. Budget 2 hours; defer error-message work first, never verification.

No stored data migration, new dependency, auth model, retry, timeout, UI or outbound service. Name change is a worker tool-contract change; worker instructions and policy update together. An actively bound old worker still owns the old coordinator name. A reload alone is NOT a proven migration: shared bindings survive bridge disposal. Before starting a new coordinator, conflicting old worker sessions must release their bindings through the normal host lifecycle, then reopen with the new status name. An opt-in real bridge test must prove that the old active definition is rejected and explicit unbind/rebind recovers. Do not remove bridge conflict checks or override active definitions. Real migration remains gated on installation/reload approval and identifying affected sessions; no forced bridge state changes.

## Acceptance criteria

- Both coordinator-first and worker-first bind orders succeed at one location.
- Repeated binds and bridge plugin reload preserve identical definitions; unbinding cleans up without altering another session.
- Worker input accepts only status and cannot execute add, kill, plan or stop even through the coordinator tool handler.
- Role-specific disabled-tool policies block only the required role's tool.
- Board post/read remains available and identity-bound.
- Actual worker startup and board communication are separately reported as unverified until an approved installed test runs.

## Rollout and rollback

First run synthetic tests with real Morphise definitions, then an opt-in integration against the installed bridge. Run TypeScript and full suite. Present evidence and obtain installation/reload approval before an end-to-end smoke test. Release only the tested code. Restore the previous released revision to roll back; no data conversion. Rollback reintroduces the known conflict and must not be described as a working swarm solution.

## Parts

- [x] Failing schema coexistence and role-policy regressions.
- [x] Rename worker status and update all consumers; preserve management checks.
- [x] Both-order bridge lifecycle tests, role restrictions, board tests, TypeScript, full suite.
- [ ] Approved install/reload and actual startup/board communication.

## Independent check

Independent check found one blocking upgrade-path claim. Fixed: explicitly require retirement of active old worker bindings before coordinator installation, add old-binding transition regression, and retain the host conflict check. Applied, not re-checked.

## Changes made

Minimal autonomous task scope: audit every Morphise defineAgentTool factory and its injection paths for same-name/different-definition variants. Fix this failure class only. No unrelated fixes, Misa changes, bridge edits or installed-file edits. Release authorized; installation/reload still requires explicit approval. Preserve worker status-only schema and management execution checks.

Implemented distinct worker status tool, shared role-aware names, protocol/policy/activity updates. Tests cover both orders, repeats, bridge reload/cleanup, old-worker migration, management denials, role-specific disabled tools and board behavior. Real startup is not yet verified.

Fresh diff review: no blocking implementation defect; two must-verify test gaps fixed. Registered hook tests now assert exact role tools and both directions of role-specific policy plus shared board denial. Bridge migration test retains an unrelated binding, reloads with an active old worker, rejects coordinator binding, then normally unbinds the old worker and recovers. Applied, not re-checked. Team suite afterward: 91 passed, 1 skipped. Full suite before those final test-only additions: 2657 passed, 36 skipped. Typecheck passed after additions. Installed bridge regression was also seen red when the worker name was temporarily restored, then green after restoration.

Audit: all discovered Morphise agent-tool factories inspected. Only team roles used distinct contracts under one name. Combined factory test covers show, proposal, both team roles, Auto-fix, artifacts and A2UI across repeated instances. Static HTML MCP definitions and native plan instruction/environment changes reviewed; no additional conditional schema collision found. This is bounded to current Morphise source, not all installed plugins.

Approved actions: commit and push fix-swarm-tool-contracts, open and merge its PR, publish v0.223.10. Parked: installation/reload and actual worker startup/board smoke test require approval. Do not install Misa or change the bridge.

## Open questions

Installation/reload approval and exact smoke-test target remain gated. Misa is excluded. Shipping requested, but live verification and production read-only restrictions still apply.
