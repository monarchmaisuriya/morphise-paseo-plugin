# OpenCode swarm tool contract collision

Date: 2026-12-26 23:44
State: diagnosed and implemented; local regression and installed-bridge integration verified. Real worker startup, installation and release pending.

## Impact and evidence

Four worker binds failed with `Conflicting Paseo tool definition: paseo_swarm` at 2026-12-26T17:51:33.079Z, .084Z, 17:55:20.026Z and .031Z. [verified: /Users/monarchmaisuriya/.local/share/opencode/log/opencode.log:154491-154493,157569-157571]

Paseo 0.22.4, OpenCode 2.5.1. Morphise installed revision ade6606820befd45760db1c507616a5ee9d4126f, version 0.223.9. The outer transport advice obscured the bind rejection; no network fault was established.

## Mechanism and root cause

Workers and coordinators registered different schemas and descriptions under one name. The bridge shares definitions by location and refuses replacement while any active binding uses a conflicting name. It installs definitions before recording the new binding. This correctly stopped worker registration. [verified: installed Morphise server/team/tools.ts:20-53; installed bridge server.js:7055-7065,7140-7149,7213-7224; state.mjs:3-10]

False assumption: role-scoped visibility implied role-scoped definition storage. The contract producer owns the fix; the bridge conflict check stays intact.

## Structural correction

Workers receive paseo_swarm_status with status-only input. Coordinators keep paseo_swarm. Both roles retain identical board tool contracts. A shared role-name selector drives definitions, known-tool policy and runtime required-tool checks. Worker instructions and activity labels use the new name. Existing execution checks continue to reject worker add, kill, plan and stop even when the coordinator handler is called directly.

Recurrence test: no, the two role schemas no longer occupy the same tool name. This prevents the confirmed role collision; it is not a claim that all possible future tool bugs are impossible.

## Audit scope

Read every Morphise defineAgentTool producer and injection path: show-in-Paseo, swarm proposal, team role tools, Auto-fix, project artifacts and A2UI. The confirmed role-conditional collision was in team tools. Other factories use fixed descriptions/schemas; their runtime behavior reads caller state at execution. Added a combined repeated-factory manifest regression. HTML MCP tools are static named schemas; headless availability changes which tools are listed, not their definitions. Native plan tools change environment/instructions, not registered agent schemas.

## Verification

- Red: three tool-contract regressions failed on old code, including both binding orders with the exact conflict label. Log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/swarm-contract-red.log.
- Green: role schemas, all four worker management denials, outsider identity, role-specific disabled tool checks and board tests passed.
- Installed-bridge integration: current bridge code executed unmodified against a local synthetic HTTP server and plugin-context double. Both binding orders, repeats, per-session visibility, bridge setup/disposal/reload, partial/full unbind cleanup and old-worker migration passed. No real service session, private credential or provider call involved.
- Full suite: 2657 passed, 36 skipped, 265.59 seconds. After the final test-only review additions, the team suite passed 91 tests, 1 skipped. No production code changed between those runs.
- TypeScript and git diff checks passed.

## Upgrade caveat and rollback

An active pre-fix worker still owns the old paseo_swarm status-only name. Bridge reload alone does not clear shared definitions or bindings. The real-bridge regression confirms it is rejected while active and recovers after normal unbind followed by rebind with the new contract. Existing old worker bindings must be retired through the normal host lifecycle before new coordinator bindings; no forced state overwrite or conflict-check removal.

Installation/reload remains explicitly gated. Real worker startup and a worker board post/read must be recorded after approval. Do not call the end-to-end goal verified before that. No Misa work, release or launch is authorized by this change.

Rollback: restore v0.223.9 via the host's approved update mechanism. No persisted data format changes. This reintroduces the known role conflict, so rollback is a safety escape, not a swarm workaround.

## Follow-up

Paseo's generic transport advice is a separate follow-up. Preserve the specific bind error in future upstream work; no bridge or host source edited here. Owner: Paseo bridge maintainers. Priority: diagnostic clarity, after contract fix.
