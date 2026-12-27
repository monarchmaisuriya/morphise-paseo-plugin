# Current Steps with honest source context

Date: 2026-12-27 13:33
Status: implementation verified, shipping; full because cached data, public optional fields and user-facing behavior change.
Task brief: /Users/monarchmaisuriya/Experiment/morphise-current-steps/docs/2026-12-27-1333_current-steps_investigation.md
Research: /Users/monarchmaisuriya/Experiment/morphise-current-steps/docs/2026-12-27-1333_current-steps_research.md
Base: 5193a714009503291e07645f79ca198167853ac6; branch fix-current-steps.
Closing steps: commit/push fix-current-steps; open and merge its pull request into main; publish v0.225.1; update the existing local morphise plugin to that tag. No daemon/agent restart.

## Context and problem

The Steps card must report the task list recorded by the agent and where it came from. A long chat retains old unfinished tasks through hundreds of later requests, then labels them running just because the chat is active. The exact inspected chat has no newer published task list, so inventing current steps is not a fix.

## Goals / Non-goals

Additional release goal: Activities Artifacts lists only current-workspace records, across its chats. Shared project storage, agent project-wide tools and existing read/open/delete contracts remain unchanged. The list RPC adds optional scope=workspace while omitted scope preserves project behavior. Unknown workspace records remain stored but are excluded from this scoped list. New two-workspace integration test proves boundary filtering; browser proves scope request and no foreign/unknown rows. No data migration or deletion.

Show the newest valid committed snapshot, preserve explicit clearing, retain provenance through paging and cache reload, and distinguish recorded history from current-request tasks. Current-request match means source context only, not proof of execution. Success: stale fixture never shows a running label or current-task progress; clear fixture yields no old tasks. Guardrail: zero provider turns or modifications to saved conversations. Check these at final local verification. Native-device visual validation is out of scope; browser checks at 320 and 700px, light/dark and keyboard are in scope.

Non-goals: force an agent to publish tasks, parse prose/Markdown into authoritative tasks, alter goal-swarm runtime, redesign other Activities cards, fix Paseo internals, migrate active agents or add an LLM classifier.

## What is true today

See investigation and research for source evidence. The existing parser, shared by Activities and inline cards, accepts normalized todo snapshots only. Brief cache stores only text/status; empty is also used for no plan. UI marks in_progress running from global chat state. Invariant missing: a displayed plan must retain its originating request and explicit snapshot presence.

```text
Paseo task snapshot / native completed write
  -> shared reader (changed: native full-list support)
  -> brief source metadata (new: snapshot/request context)
  -> merge (changed: explicit empty replaces old list)
  -> Steps card (changed: recorded history vs current request)
```

## Options considered / Decision

Research compares retaining source, discarding every prior list and upstream-only normalization. [decided] Retain source, never merge task contents across snapshots. Empty snapshot wins; absence carries prior source unchanged. Preserve cancellation. New prompts do not delete task history, but old source context is labeled and collapsed. No semantic guess that a bare continuation is or is not the same task.

## Cost and scope

Assumed estimates: shared parsing/provenance 0.5/1/2 hours best/likely/worst; cache lifecycle 0.5/1/2 hours; UI/browser 0.5/1/2 hours; review/full suite 0.5/1/2 hours. Total 2-8 hours. Biggest uncertainty: legacy source metadata recovery. Cut extra visual polish first, never source/clear/refresh tests. Changes reversible; persisted optional fields ignored by old readers. Read-only raw user history remains outside git.

## Design

1. Extend shared StepStatus and brief step schema with cancelled; task counts do not call cancelled tasks done. Reuse one shared reader for normalized todo and completed exact-name todowrite with unknown-detail input.todos (content/status). Ignore running/failed writes; no generic tool-name regex as a parser. Validate native input before accepting it; malformed writes do not produce false completed state.
2. Add optional nullable stepsSource to brief: at, turnId, requestAt, request (short source prompt), requestId (source message/call identity). Store latestRequestId separately. Null means no task snapshot in that read; an object with steps:[] represents explicit clear. buildBrief derives it from actual timeline order, not timestamp ordering. New source replaces old even when empty; absence preserves source. A list is current only with matching nonempty request IDs. Missing IDs remain unconfirmed. Legacy cache without provenance remains visibly unknown and triggers a normal history rebuild on open, not a global data migration.
3. Keep a cached old plan only with its source. A source-request mismatch shows Last recorded steps, the recorded request and timestamp, and a sentence that the latest request has no newer published task list. Historical lists are folded; user can expand all tasks. Never attach current failures by index to an unconfirmed old list. No blanket running label from chat state: use reported in-progress wording. Missing/empty current list gets a plain empty state. Read errors keep an explicit unknown/error signal, never a success claim.
4. Activities timeline events use the shared reader to detect committed updates. Request a rebuild on those updates, user prompts, replacement, rewind and restoration. A source reset requests a fresh timeline reconstruction, not fallback to retired history. Existing per-agent serialization/coalescing remains the write owner. Handle late responses and unmount through existing generation boundary. No per-tool rebuild storm.
5. Recovery: old briefs are readable; provenance absence invalidates completeness for one lazy rebuild. Do not mark older-history scan whole when its page budget exhausted. Errors and incomplete data remain distinguishable. Never mutate source timeline or use paid calls.

Design checklist: safe optional null defaults; additive compatible schema fields and cancelled enum expansion internal to task rendering (all readers updated); quality scenario live snapshot appears after the existing 3-second coalescing window with a fresh read; reliability errors show unknown and retry uses existing refresh; no new trust/auth/network boundary; views diagram above; logs use existing Activities failures; WCAG 2.2 AA keyboard/labels/reflow checked with existing tokens; experiments local deterministic tests only; no missing external dependency; edges cover clear/no-update/partial/legacy/failed/cancelled/reconnect/rewind; shared parser is the leverage point. No new configurable limits. New service or framework n/a.

Existing components retain source tasks, full History, progress for current recorded lists, counts and show-all controls. Improve these owners rather than add a second plan store. Undo: code rollback, rebuild derived brief if needed; no irreversible source writes.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Prompt boundaries do not equal goal boundaries | Continuing plans appear historical | Say not updated for latest request, preserve details; never delete |
| Cache lacks source | Cannot prove freshness | Unknown label and lazy reconstruction |
| Reset/rewind retains retired plan | False steps return | Fresh rebuild excludes stored plan fallback and older scan invalidation |
| Expanded cancelled status | Other renderers show pending | Update every StepStatus consumer and test |
| Late rebuild races | Old state overwrites new | Serialized owner and generation tests |

## Acceptance criteria

- Given an old list and a later request, it remains readable as last recorded work and is never labeled currently running.
- Given newer todo items:[], old tasks never return through join, pagination or restart.
- Given native completed todowrite, newest valid full input replaces prior tasks; failed/running calls do not; cancelled remains cancelled.
- Given equal timestamps, timeline order selects the later operation.
- Given old schema cache, source freshness is unknown until reconstructed.
- Given live task update, reconnect or rewind, the displayed data refreshes without waiting for turn completion and retired steps cannot reappear.
- Given a long task name, show-all/expanded view retains full text at 320px with keyboard controls.
- Given no current task publication, UI says so rather than manufactures steps or implies completion.

## Rollout and rollback

Local fixtures -> full suite/typecheck -> independent review -> PR/merge/release/install. Any false-current, resurrected clear, cross-chat state or regression blocks release. No flag: this corrects derived state, not a new optional feature. Optional metadata is ignored by older code; cancellation needs the matching plugin client/server pair. Source conversations unchanged. Keep investigation/plan in repository.

## Parts

Files: shared/steps.ts, shared/chat-brief.ts, server/chat-brief.ts, client/activities-panel.tsx and corresponding existing/new tests; client/steps-card.tsx and activities-look.tsx only for shared cancelled rendering. README documentation. No other functional files unless tests prove a direct dependency.

### Snapshot and source walking skeleton

Depends on: none.
- [x] Failing-first clear/native/provenance tests; shared parser and build/merge source metadata. Exact replacement and source context survive deterministic local integration.

### Cache and live reconciliation

Depends on: snapshot/source.
- [x] Legacy lazy rebuild, reset exclusion, partial history, live event reconciliation. Persisted and browser fixture lifecycle tests pass with no old-list resurrection.

### Honest Steps interface

Depends on: previous parts.
- [x] Current vs recorded labeling, no synthetic running, cancelled state, full expansion and keyboard/reflow. Browser interaction tests pass at narrow/wide and light/dark.

### Verify and review

Depends on: previous parts.
- [x] Full suite, typecheck, diff check, independent code review, regression proof for findings and RCA. All executed checks pass; limitations recorded.

## Independent check

Independent research check passed all criteria. Plan findings applied, not re-checked: cache validity must include missed reset events, not only legacy cache upgrade; new cancelled enum values are not compatible with old closed-enum readers; cancellation needs a terminal-state policy. Fixes: validate/reconstruct on first view per observation (and after the last listener leaves), drop old fallback on reset, fence in-flight history by generation; document same-version client/server requirement and derived-cache rollback; treat cancelled as terminal but never completed, count separately and permit existing cleanup eligibility only with its other safety checks. No finding contested.

Compatibility correction: optional stepsSource is additive; cancelled status is a closed-enum expansion and requires matching client/server bundles. Paseo plugin reload supplies that pair. Rollback to pre-fix code may reject a derived brief containing cancelled and must lazily rebuild from unchanged timeline; no source task data is deleted. This is not presented as mixed-version-safe cancellation delivery.

## Changes made

Baseline affected tests passed. Explicit-empty and source-provenance regressions were seen failing on original code. Shared replacement parsing and persisted source context now pass the focused suite.

Artifact scope regression failed before its handler change and passed after: workspace-a returns both of its chats, excludes workspace-b and unknown ownership; omitted scope still returns project records. Browser verifies the scope input and excludes foreign/unknown rows.

Activities browser suite passes with old task context collapsed, exact source text visible after keyboard expansion, cancelled text, no synthetic task-running animation, current task updates, rewind refresh and workspace artifact filtering. Updated drag test locates the visible header instead of a duplicate hidden text match; original end-to-end drag assertion remains.

Failure lesson: broad fresh reconstruction initially dropped helper questions and caused duplicate history reads. The owning store now preserves helper fields only for the same reply, records the opened state after a successful build and invalidates source fallback by generation. Existing helper/history tests pass.

VERIFY: ran `npm test -- shared/current-steps.test.ts shared/native-steps.test.ts server/chat-brief.test.ts server/project-artifacts/workspace-list.test.ts`: PASS (exit 0). Log /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/current-steps-regressions.log.

VERIFY: ran `npm run typecheck`: PASS (exit 0). Log /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/current-steps-types6.log.

VERIFY: ran `git diff --check`: PASS (exit 0).

Independent code review completed. Three blocking drafts survived separate independent refutation and were fixed: hook-before-view cache trust, equal-timestamp request collisions, and incomplete empty-state claims. Request message IDs now establish freshness; missing identities remain unconfirmed. Only freshly created cache data may establish initial opened state, not a hook rebuilding an inherited cache. Partial task-free reads no longer assert absence. Regression files cover these cases; fixes applied and tested, not reviewed by a second reader.

VERIFY: final post-review full suite with UI runtime, Playwright and installed bridge enabled: PASS (exit 0; 398 test files passed, 4 skipped; 2801 tests passed, 36 skipped; 296.78 seconds). Command: `MORPHISE_UI_RUNTIME=/tmp/morphise-parity1226/ui PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers MORPHISE_OPENCODE_BRIDGE=/Users/monarchmaisuriya/.config/opencode/plugins/paseo-managed-bridge/server.js npm test -- --no-file-parallelism`. Log: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/activities-fixes-full-final.log. TypeScript and diff checks pass. Independent findings are fixed with regression proof; no open blocker.

### Approved shipping checklist

- [ ] Commit task changes on fix-current-steps, push origin/fix-current-steps and open its pull request.
- [ ] Merge that pull request into main once checks pass. GitHub workflows, deployments and hooks are empty; Pages is disabled.
- [ ] Publish v0.225.1 pointing at the merge commit.
- [ ] Run `paseo plugin update morphise --ref v0.225.1 --home /Users/monarchmaisuriya/.paseo --json`; verify running revision and unchanged daemon process IDs.

No removal of existing source history, artifacts, branches or worktrees is included.

## Open questions

None required for implementation. Missing current task publication cannot be recovered from prose without inventing authority; show absence honestly. Shipping/install remain parked.
