# GitHub and Jira item details and reminders

- Date: 2026-12-02 14:24
- Status: done; full, because this changes user interaction and persists source-linked reminders
- Repos: morphise. Folders: client, shared, server/connections, assets, docs. Files: listed in Parts
- Subagents: independent plan check and code review

## Context and problem

People working from Tasks need to inspect connected work, schedule a follow-up, and deliberately enter an action without leaving the list. Rows currently open the external service, while ellipsis opens a minimal action chooser. A focused in-app modal must retain the existing list, theme and guarded remote forms.

## Goals / Non-goals

- Row clicks open details for GitHub pull requests/issues, linked project items and Jira issues. Ellipsis opens the Actions section of the same detail experience.
- Overview shows title and description; Context shows available metadata; Actions exposes existing workspace/merge/Jira editing flows. Local reminders are available in Overview with presets, custom time, note, snooze and clear.
- Success metric: all scoped row types open details and both services complete reminder set/change/clear in synthetic browser checks on 2026-12-02. Guardrail: zero vendor mutations or workspace creations from merely opening/navigating details.
- Non-goals: new vendor mutations, comments/history pagination, full rich-text rendering, automatic remote-status synchronization, auth changes, new dependencies, changes to Paseo source. Remote descriptions render as selectable literal text; original links retain formatting on the service.

## What is true today

- TasksScreen owns service selection, selected remote reference and choose/workspace/remote modal routing. It captures Jira connection when an item is selected. [verified: client/task-hub.tsx:152-201]
- RemoteListRow owns layout and opens its URL. Its ellipsis is a sibling pressable. GitHub/Jira and project items use it. [verified: client/task-list.tsx:16-36; client/task-projects.tsx:25]
- RemoteItem contains a reference/title, not list metadata or description. GitHub has no detail RPC; Jira detail already reads description and transitions. [verified: shared/task-views.ts:4; shared/connections.ts:109-120; server/connections/jira.ts:106-125]
- Vendor credentials stay server-side. GitHub uses fixed gh argument arrays with a 20-second timeout; Jira validates connection identity and refuses redirects. [verified: server/connections/github.ts:79-97; server/connections/jira.ts:68-105]
- ReminderPicker resolves chat/workspace/task targets and sends pure operations. createTaskWriter reapplies operations to the latest document after revision conflicts. Tasks already support URL links and reminders, so no persisted schema change is required. [verified: client/reminder-picker.tsx:15-54; client/task-store.ts:31-46; shared/tasks.ts:75-101]
- Assumptions on changed path: selected host is supplied by taskHost; selected metadata is a snapshot, not live. No existing host-change dismissal of the selected modal was found. That must be added. [verified: client/task-hub.tsx:165-199]

```text
Task list row -> external URL
Ellipsis -> chooser -> guarded remote/workspace form
Reminder picker -> task operation -> revisioned task document -> existing reminder delivery
```

## Options considered

| Aspect | Expand rows inline | Focused detail modal |
|---|---|---|
| How | Reveal details in each list row | Reuse host Modal and replace chooser with sections |
| Fit | Existing rows are compact scanning surfaces | Existing editor/action flows already use host Modal |
| Gives up | List density and stable row height | Simultaneous inspection of several items |
| Cost/risk | More list state and scroll movement | Small new detail component and scoped read |
| Failure | Long descriptions displace neighboring rows | Wrong scope if host/account changes are not gated |
| Evidence | client/task-list.tsx:20-34 | client/task-hub.tsx:197-199 |
| Completeness | 6/10 | 9/10 |

RECOMMENDATION: focused detail modal because it preserves list scanning and existing protected action flows.

## Decision

- [decided] Use host Modal and Morphise tokens, Overview/Context/Actions sections, bounded scrolling, wrapping metadata, explicit original link. Use the current checkout on a feature branch; preserve untracked documents and installed dependencies.
- [decided] Reuse existing guarded action forms. Add a Back to details path without stacking dialogs. Do not remove merge head checks, Jira revision/connection checks, explicit confirmations or no-blind-retry controls.
- [decided] Reminders are local source-linked tasks, not writes to GitHub/Jira. A new remindRemote operation owns lookup/create/update on the latest task document. It matches exact source URL, prefers open nonarchived tasks (soonest reminder first), reopens a nonarchived Done holder when setting a reminder, never revives archived tasks, and creates nothing when clearing a nonexistent reminder. Replay cannot create duplicates. Titles truncate to the task schema's 200-character limit; links remain exact.
- [decided] Keep the persisted task schema unchanged. No account secrets or descriptions are persisted by inspection. A deliberately saved reminder stores task title, source URL, reminder time and optional note in the existing host task document.
- [decided] Add a read-only GitHub detail RPC using the existing issues endpoint for description, labels, assignees, state and author for both issues and PRs. Use existing Jira detail for description; list Context is explicitly a snapshot. Scope detail and project keys by installation host/account or Jira connection. Host remount or observed identity changes dismiss selection. Revalidate GitHub identity for description reads and vendor identity at action entry; vendor failures never block local reminder access. There is no immediate external-account-change subscription or atomic GitHub account binding; do not switch gh accounts during a merge. Existing Jira server connection checks remain authoritative.

## Cost and scope

Estimated implementation and verification: 2-4 hours (assumption, no comparable timing recorded). Main risks: stale scope, reminder duplicates and regressions in existing action flows. Blast radius is Tasks remote lists, shared reminder operations and the reminder picker; other reminder targets remain unchanged. Cut optional visual embellishment first, never reminder correctness or guarded actions. All code changes are reversible; saved reminders remain ordinary tasks readable by the previous release.

## Design

```text
GitHub/Jira row -> detail modal [changed]
                    | Overview -> description + reminder picker [new]
                    | Context -> labelled snapshot facts [new]
                    | Actions -> existing protected form -> Back to details [changed]
Reminder selection -> remindRemote [new] -> latest task document -> existing alerts/Today/sidebar
```

1. Safe defaults: opening details never submits anything. Empty descriptions say No description. No reminder is the default. Existing server validation owns vendor reference and auth checks.
2. Contracts: compatible additive GitHub detail RPC, no persisted format migration. New pure reminder operation executes in clients before the same version-1 task document write; old readers see ordinary tasks.
3. Quality scenarios: all content remains within 390/700/1440px viewports in dark/light synthetic checks. At most one initial description read per opening; no automatic mutation retries or fetch-all loops.
4. Reliability: reuse revision-checked task writer. A save error remains visible and does not claim success. Release gate is all targeted tests passing; no runtime recovery/loss guarantee beyond the existing settings store. A failed post-update plugin status aborts rollout.
5. Trust model: client reference -> schema validated RPC -> fixed vendor API path/daemon credentials -> literal text in UI. No remote HTML, scripts, images or instruction execution. Reminder task writes use existing selected-host settings permission and revision boundary. Validate GitHub repo and positive item number before outbound read.
6. Views: client Tasks owns selection; new RemoteDetail owns presentation/read state; server connections owns credentials/detail read; shared task-ops owns source reminder identity. Existing reminder worker owns delivery.
7. Observation: UI shows Loading, request error with explicit retry, saved reminder phrase and task link. Existing vendor warning logging remains. Abort release on any new uncaught render error, wrong-host read or opening-triggered mutation.
8. Accessibility/privacy: target WCAG 2.2 AA through host modal behavior, labelled native pressables, keyboard-operable section/reminder controls and theme tokens. Verify synthetic keyboard activation and real host focus/Escape where available; report untested native behavior. No extra transcript or credential access. Design sources: orchestrator references/design/ADAPTATIONS.md, impeccable/WORKFLOW.md, impeccable/reference/shape.md and craft-floor.md; Paseo docs/design.md and docs/menus.md. Preserve incumbent visual system, not source launchers/scripts.
9. Experiments: n/a, no A/B rollout.
10. Prerequisites: existing node_modules, Paseo checkout React Native Web/Playwright runtime, gh authentication and local plugin CLI. Runtime located at /Users/monarchmaisuriya/Experiment/paseo/node_modules. Registry publication needs an approved public pin update PR, never automatic registry merge.
11. Edges: empty/null descriptions, deleted/inaccessible items, invalid references, timeouts, no task data, task capacity, archived/Done holders, simultaneous reminder creation, repeated actions and host/account changes get tests or explicit inline states. A Done-only board refuses setting a source reminder with an actionable error before any write, both for new and existing holders; clearing remains allowed. Vendor errors never block local reminder management. Project drafts remain noninteractive without a reference.
12. Leverage: exercise PR, issue, linked project item, Jira issue, existing reminder, missing task and Done/archived reminder scenarios. Existing local tasks/chat/workspace reminder targets must pass regressions.
13. Margins: keep task limits (2,000 cards, 200-character title) and reminder bounds (1 minute to 7 days). No new unbounded cache/list/timer.
14. Extension: comments, rich rendering and new remote mutations are separate work only when requested.

External reference: https://docs.github.com/en/rest/issues/issues#get-an-issue (read in this session; page advertises REST version 2026-03-10). Host runtime contracts: https://paseo.sh/docs/plugins/reference.md and publishing.md (unversioned public pages), cross-checked against installed @getpaseo/plugin 0.16.0-beta.1 and existing modal usage.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation / detection |
|---|---|---|---|
| Host/account changes with an open item | Medium | Wrong vendor target | Scope token gate and remount/close before reads/actions; browser regression |
| Concurrent reminder set duplicates tasks | Medium | Duplicate alerts | Resolve URL inside replayed operation; conflict/replay test |
| Archived/Done task silently suppresses reminder | Medium | Missed alert | Ignore archived and reopen Done when setting; unit tests |
| Remote description unavailable | Medium | Missing context | Visible error and explicit retry; keep local actions usable |
| Modal focus/overflow differs on native | Medium | Unusable controls | Host Modal + native primitives; narrow synthetic tests; disclose native not run |

## Acceptance criteria

- Given a PR, issue, linked project item or Jira row, when activated, then one in-app detail modal opens and no external URL or remote mutation runs.
- Given ellipsis, when activated, then Actions opens for the same item; original link opens only on explicit press.
- Given Overview/Context, when loaded, then title, description or truthful empty/error state and available labelled metadata are readable without overflow.
- Given either service, when a reminder is set/changed/snoozed/cleared, then the source-linked local task reflects it after reopening and no vendor mutation occurs.
- Given repeated/conflicting reminder operations, when applied to the latest document, then one active source reminder holder is reused; Done reopens, archived remains unchanged, clear missing creates nothing.
- Given a guarded action, when entered and returned, then detail context is recoverable without simultaneous dialogs; existing explicit submit protections remain.
- Given a host switch or observed account/connection change, then stale item details/forms are not carried into the new scope. Given identity failure, then remote action entry reports it while local reminders remain usable. Immediate detection of an external gh account change after action entry is not guaranteed.

## Rollout and rollback

Entry: independent plan check, tests and typecheck. Build and review before release. Exit: targeted non-skipped browser tests, relevant unit tests and plugin running at released revision. Abort on regression, stale scope or unsolicited mutations. Commit feature branch, merge to main only if remote has not diverged, release a new minor version because this adds user behavior, update local managed installation by supported CLI, submit registry update PR with exact tag/commit. Never restart daemon, edit managed checkout or mutate real Jira/GitHub work during testing. Rollback local install to previous cebb42b release using supported source update; code rollback is a separate revert commit, never destructive reset. Keep plan and branch as audit records.

## Parts

| Files | Action | Why |
|---|---|---|
| shared/task-ops.ts, shared/task-ops.test.ts, client/reminder-picker.tsx | change | Atomic URL-linked reminder target and existing picker reuse |
| shared/connections.ts, server/connections/github.ts, github.test.ts, register.ts | change | Compatible read-only GitHub description contract |
| client/task-detail.tsx | create | Scoped detail sections and reminder UI |
| client/task-list.tsx, task-hub.tsx, task-projects.tsx | change | Row and ellipsis routing, scoped selection |
| client/task-remote-actions.tsx, task-workspace.tsx | change | Back to details without stacked modals |
| client/task-hub.browser.test.ts | change | Real rendered interaction and side-effect regression |
| README.md, OVERVIEW.md, CHANGELOG.md, package.json, package-lock.json, assets/remote-details.png | change/create | User behavior, release version and synthetic screenshot |

### Source-linked reminder operations
- [x] Add failing operation test then implement URL-linked reminder semantics, including replay, Done, archived and invalid cases. Targeted operations suite passes. Task-capacity enforcement remains the unchanged schema validation; no dedicated new capacity case was added.
- [x] Extend existing picker remote target. Browser exercises preset, snooze and clear for both services.

### Detail surface
- [x] Add failing detail-read test then implement validated read contract. GitHub connection tests pass and no write request is used.
- [x] Add row activation and detail sections, scoped selection and return paths. Non-skipped task-hub browser test proves PR/issue/Jira row opening, offline reminders and existing action guards. Project-card opening is statically wired, not separately clicked in the test.

### Verify, review and publish
- [x] Run typecheck, affected tests and full Morphise suite (never the Paseo suite); inspect rendered synthetic output. Final typecheck passes. Full suite with MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright npm test -- --maxWorkers=4: 201 files passed, 3 skipped; 1,515 tests passed, 24 skipped; 19.00 seconds. Synthetic list theme/width matrix and dark detail widths 390/700/1440 pass; native and actual host focus/gesture checks not run.
- [x] Fresh independent code review; valid findings fixed with regression tests. No open blocking findings; fixes applied without second review. Initial reminder-create and detail-read tests were observed red then green. Additional edge and review regressions were written after implementation, not observed red; this is a verification limitation.
- [x] Update docs/version, commit, merge, release, update local plugin and submit registry PR. Release: https://github.com/monarchmaisuriya/morphise-paseo-plugin/releases/tag/v0.91.0. Source commit: 7276490457ae7e6946ea7e9295c748125d294dd2, fast-forward merged and pushed to main. Local managed plugin reports running at that exact commit. Registry PR: https://github.com/getpaseo/plugins/pull/4074, pending independent registry approval. Online changed-record validation: 1 record matches pin, 0 skipped. Use canonical macOS TMPDIR to avoid /var versus /private/var alias false positive. Existing unrelated untracked files remain unstaged.

## Independent check

Independent: one blocking and one must-verify identified. All other rubric criteria passed. Blocking: Done-only board can suppress a saved reminder. Response: fix at shared operation boundary, refuse set/reopen without an open column; tests cover new and existing Done holders. Applied, not re-checked. Must-verify: actual installation-host lifetime confirmed by Paseo packages/app/src/plugins/surface-screen.tsx:258-272 (keyed host subtree) and installation-provider.tsx:22-28 (per-installation RPC/cache). External credential changes are not subscribed; narrow the guarantee and check at description/action entry. Applied, not re-checked.

## Review

Independent static code review: two blocking findings independently confirmed, then fixed. Remote snooze now resolves the source URL on the newest document, reopens Done and refuses archived/missing/Done-only cases instead of writing an ineligible task-ID reminder. Vendor identity lookup no longer gates local detail opening; offline GitHub regression sets/clears a reminder while description read fails. Project caches now include host/account and the project component remounts on scope change. Missing real-modal/native checks remain explicit limits, not claimed passes. Applied, not re-checked by a second reviewer. Subsequent targeted tests pass; final evidence below.

## Changes made

Implemented source-linked reminders, scoped detail read/presentation, row routing and protected-form return paths. Updated behavior docs and release metadata for 0.91.0. Independent review corrected snooze eligibility and vendor-outage reminder access. Full suite and typecheck pass. Release published, local managed installation running at the source pin, registry update PR submitted. Plan retained; no branch or existing document cleanup performed.

## Open questions

None. Task-specific implementation and publishing decisions are delegated; no further confirmation pauses.
