# Activities task freshness and artifact scope

## Bottom line

Activities retained an old task list without its source request, then implied that an active chat was executing it. Artifacts used a workspace argument to select a project store without filtering workspace ownership. Both defects are fixed in their data owners, with regression tests; final release checks remain pending.

## Impact

The inspected long-running chat showed an old seven-task list after 311 later prompts. Its last task snapshot was followed by 10,854 timeline entries. This is one verified affected chat, not a measured fleet-wide rate. Activities also listed artifacts across sibling workspaces within a project, as the previous project-wide contract specified. No file was deleted or moved by the fix.

## Mechanism and root cause

```text
Recorded list without source context
  -> cached across later requests
  -> chat-wide working state
  -> old task shown as running  <-- fails here

Workspace list request
  -> project store resolution
  -> every project record returned  <-- fails here
```

The task merge also used a nonempty array as evidence of a new snapshot. That conflated no update with explicit clearing and could resurrect old tasks. The initial tests covered carrying forward useful lists, but not source-request mismatch, clearing, missed rewind or equal timestamps.

## Structural fix

- The shared task reader handles complete normalized snapshots and completed native OpenCode writes. Empty is authoritative; cancelled remains distinct.
- Derived briefs retain source request identity and source time. Current means matching recorded request identity, never timestamp coincidence or global chat activity.
- Reopening and reset reconcile cached history. Generation fencing rejects earlier scans after invalidation. Incomplete scans remain partial.
- Activities labels earlier work Last recorded, collapses it, names its source and never calls it currently running. Missing context remains unknown.
- Artifacts list adds optional workspace scope at the handler. Activities requests it; exact record workspace IDs decide membership. Project tools and unknown-ownership stored records are preserved.

Recurrence test: the same missing-source/nonempty-fallback causes cannot produce a current-task claim or resurrect a clear in the tested paths. Workspace-scoped listing cannot include a sibling or unknown workspace record in the integration test.

## Prevention and verification

- shared/current-steps.test.ts: clearing, provenance, same-turn requests, equal timestamps, cancellation.
- shared/native-steps.test.ts: native snapshots, failed/running writes, explicit clearing, invalid list, equal timestamp ordering.
- server/chat-brief.test.ts: reopening after missed reset, hook-before-first-view and reset rebuild.
- server/project-artifacts/workspace-list.test.ts: two workspace lists, sibling chats, unknown ownership, project compatibility.
- client/activities-panel.browser.test.ts: historical labeling and keyboard disclosure, incomplete empty state, native live update/reset requests, workspace filter contract and excluded records.

Raw user timeline evidence stays outside git. No provider turn, agent restart or conversation rewrite was used for diagnosis.

## Limits and follow-up

Task status remains agent-reported, not proof of software correctness. An agent that publishes no current list cannot have one reconstructed reliably from prose. Native-device screen-reader behavior was not tested; browser keyboard/reflow coverage does not establish it. Cancellation requires matching plugin client/server bundles; rollback may rebuild derived caches from unchanged history.

Owner: plugin maintainers. Check installed Activities for historical labeling and workspace-only artifacts after release. Abort installation if loading fails; keep the previous goal-capable version available. No unrelated source cleanup is part of the change.
