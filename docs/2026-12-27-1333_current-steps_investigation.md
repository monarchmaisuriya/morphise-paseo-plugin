# Current Steps: diagnosis and task brief

Status: implementation and independent review fixes verified by focused tests; final suite running. Session mode minimal, execution mode autonomous.

## Confirmed task brief

Goal: make Activities Steps accurate about which recorded task list it shows, its completeness and whether it belongs to current work. Investigate deeply, research the source contract, plan, build and independently review a structural fix.

Done means: reproduce the stale-list mechanism twice in local tests; distinguish explicit clearing from no plan update; preserve source identity/time across paginated history; never infer task execution from chat activity; reflect live plan changes without waiting for a turn end; show honest missing/stale/partial states and full task text on expansion. Run affected unit/integration/browser tests, the complete suite and TypeScript, then an independent review with regression proof for findings.

Scope: this repository's plan extraction, brief persistence/merge/read lifecycle and Activities Steps UI plus tests/docs. Preserve conversations, task tools, permissions, other Activities cards, historical plans and active agents. No change to Misa, no provider turn, no daemon restart, no saved user task rewrite.

Approved actions: local source/test/doc changes; commit/push fix-current-steps; merge its pull request into main, publish this repository's next bug-fix release, and update the existing local morphise plugin under the expanded ship direction. Do not restart the daemon or active agents.

Scope addition: Activities Artifacts must list only records saved from its current workspace, including other chats in that workspace. Project-wide agent discovery remains available. Existing records with unknown workspace are excluded from Activities, never assigned by name or guessed from project membership.

Artifact mechanism: the list RPC resolved a supplied workspace to its project's shared store, then returned every project record. Add optional scope=workspace at that list owner and request it from Activities; omitted scope retains the project contract. Source: /Users/monarchmaisuriya/Experiment/morphise-current-steps/server/project-artifacts/handlers.ts:31-40. Red/green test: /Users/monarchmaisuriya/Experiment/morphise-current-steps/server/project-artifacts/workspace-list.test.ts.

## Facts

- Screenshot's seven tasks match saved Activities brief for the affected chat. That brief says whole:true while its steps contain an old in_progress item. Evidence: read-only local saved brief inspection.
- Authenticated CLI read returned 15,298 timeline items, 19 todo snapshots. The last snapshot is item 4,443 (zero-based), with 10,854 newer entries and no subsequent todo. The seven recorded tasks are from an earlier project-porting request. Private raw evidence stays outside the repo: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/current-steps-cli-full.json.
- buildBrief chooses the last todo in the supplied entries. joinBriefs falls back to older.steps whenever newer.steps.length is zero, conflating an explicitly cleared list with absence of an update. It retains no plan-source identity or timestamp. [verified: /Users/monarchmaisuriya/Experiment/morphise-current-steps/shared/chat-brief.ts:307-310,395-415]
- Activities labels any in_progress step as running whenever brief.state is working/waiting, regardless of which prompt last updated that plan. [verified: /Users/monarchmaisuriya/Experiment/morphise-current-steps/client/activities-panel.tsx:451-452]
- Activities currently rebuilds on todo/user_message/failed-tool events but only reads the cached brief on host changes. Successful task-tool calls and timeline replacement/restoration are not handled in that event condition. [verified: /Users/monarchmaisuriya/Experiment/morphise-current-steps/client/activities-panel.tsx:85-110]

## Hypothesis ledger

| Theory | Prediction | Result |
| --- | --- | --- |
| Display truncation alone | Expanding the card reveals a newer plan | Disproved for reported stale list: persisted seven tasks are already old |
| Newer todo snapshots dropped by pagination | Full timeline contains a more recent task snapshot | Disproved for inspected chat: full history's newest todo matches persisted old list |
| Stored plan loses its source context | Old tasks survive newer prompts and are described as running | Confirmed by source trace; local regression pending |
| Explicit clear is resurrected by merge | New empty todo loses to old nonempty plan | Confirmed by source trace; local regression pending |
| Task updates lag because refresh reads cached data | Live event may rebuild incompletely or miss replacement | Open; needs controlled lifecycle test |

## Parked

- None at present. Do not remove worktrees, branches, source conversations or existing artifacts as part of shipping.

## Run state

| Part | Status | Proof |
| --- | --- | --- |
| Diagnose and research | passing | Source/runtime chain and independent research check complete |
| Plan | passing | Independent findings applied with compatibility/cancellation policy |
| Build and verification | passing | Final full suite 2801 passed, 36 skipped; browser/typecheck/diff pass |
| Independent review | passing | Three findings independently refuted, confirmed and fixed with regressions |

Steering: none.

## Run log

- Direct anonymous loopback SDK connection requires a password. Used authenticated Paseo CLI for read-only history instead; no access configuration changed.
- Work isolated from latest origin/main at 5193a714009503291e07645f79ca198167853ac6 in branch fix-current-steps. Dependency tooling is a symlink to existing installation, not newly installed packages.
- Workspace artifact bug reproduced red/green at list handler. Scope is a compatible optional input; project tools unchanged.
- Browser drag probe initially matched a hidden duplicate header. It now locates the visible arrangement control and starts inside the title handle; the original drag-to-end assertion passes.
- First complete suite passed 2798 tests with 36 skipped before final review corrections. It does not substitute for the final post-fix suite.
