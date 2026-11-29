# Remote task workflows and service presentation

- Date: 2026-11-30 03:10 (system clock)
- Status: implementation complete, verified; v0.87.0 release pending. Approved for autonomous implementation by M's repeated instruction to finish all tasks without questions; full because it adds remote write operations and persisted saved views.
- Repo: morphise; client/tasks, server/connections, shared contracts, UI tests, README and CHANGELOG.
- Subagents: independent plan check only.

## Context and problem

M wants to work from Morphise's existing Tasks screen rather than leave for GitHub Projects, saved filters/favourites, workspace creation, PR merge and Jira issue editing/status changes. M also wants actual GitHub/Jira service icons and no bright border on pointer-selected rail icons. Preserve keyboard focus visibility. [decided: M, chat 2026-11-30]

## Goals / Non-goals

Success: each requested workflow is exposed and passes a browser or boundary integration test, checked before release on 2026-11-30. Guardrail: zero remote writes during development tests; zero automatic mutation retries. Test remote writes with synthetic responses; live verification is read-only.

Non-goals: project administration or field editing inside GitHub Projects, bulk merges/edits, admin bypass, branch deletion, automatic merge queues, Jira custom-field form generation, unrequested authentication scope changes. Jira edits cover summary and optional explicit description replacement; transitions use the statuses Jira returns, and unsupported required-field transitions stay disabled with an explanation.

## What is true today

- Task source switcher uses `Github` and a generic `PanelsTopLeft` icon, and GitHub renders only PR/issue tabs. [verified: client/task-hub.tsx:23,41-53]
- Remote list/create contracts and registration are in shared/connections.ts and server/connections/register.ts. GitHub uses argument-array CLI calls; Jira uses one validated site and redacts credentials. [verified: server/connections/github.ts:79-105; jira.ts:68-96]
- No remote update or merge methods exist. [verified: github.ts, jira.ts full reads]
- Rail selected/hover Filled buttons intentionally change to foregroundMuted border; focus-visible uses full foreground outline. [verified: client/polish/web/sidebar-rail.ts:66,81]
- Paseo workspaces.create is already used by Dispatch, accepts branch-off worktree sources, and opens through navigation. [verified: client/dispatch.tsx:251-255]
- Official Paseo docs show PR checkout with source action checkout and checkoutSource `{kind: change_request, forge: github, number}`. [verified: local public-docs/plugins/reference.md:2377-2389; packages/client/src/index.test.ts checkout examples]
- gh installed is 2.105.0; `gh project list`, `gh project item-list`, and `gh pr merge --match-head-commit` documented online and confirmed by local help. [verified: https://cli.github.com/manual/gh_project_list, https://cli.github.com/manual/gh_pr_merge; local --help]
- Jira REST v3 has GET/PUT issue, GET transitions and POST transitions. Descriptions use Atlassian Document Format. [verified: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/]
- Assumptions: Projects requires the account's existing project read permission (not yet tested live); fail visibly if absent, never refresh auth automatically. Jira live credentials are not available. No live-write verification is planned.

## Options considered

| Aspect | Extend current screen (chosen) | Open vendor UI only |
| --- | --- | --- |
| Mechanism | RPC preview/write forms, native workspace SDK, device saved views | Links to vendor pages |
| Fit | Reuses services, query cache, local task UI and modals | No local writes/contracts |
| Cost/risk | Several service-boundary tests and explicit stale-state protection | Low code but does not deliver in-app workflows |
| Failure | Visible service/permission errors; preserve drafts | External browser required |
| Completeness | 9/10 for defined scope | 4/10 |

RECOMMENDATION: extend the existing screen because link-only actions do not meet the requested workflows.

## Decision

- Separate presentation from operations: new task-icons.tsx, task-workspace.tsx, task-remote-actions.tsx, task-saved-views.tsx. Keep task-hub the composition root. [proposed: agent]
- Saved filters capture source, search, GH item/state or Jira tab/sprint. Store in a new device settings document `task-views`, not the shared task schema. Favourite item snapshots retain service identity/title/URL only plus repo/number or Jira key; opening action re-fetches the current item. Saved data is separated by selected host and Jira site. [proposed: agent]
- Projects: owner input defaults @me; paged GraphQL listing or bounded CLI list with disclosed limit, then project items with displayed status and links. No project mutations. [proposed: agent]
- Workspace: user chooses a registered local Git project; show source title/URL and destination; SDK creates an isolated worktree. PRs can checkout the PR only after repository remote matches the item's repo; issues/Jira branch from the chosen project's default. No agent prompt runs automatically. Save the source link as a local Morphise task linked to the workspace after success; partial link-save failure reports the created workspace and never retries creation. [proposed: agent]
- Merge: preview current PR number/repo/title/head SHA/base, allowed merge methods, draft/mergeability/check state. Explicit confirmation includes method; server re-reads and uses the reviewed head SHA. No admin bypass, no delete-branch, no auto-merge. Use REST merge with sha/merge_method for exact result semantics (not gh pr merge, which can silently enqueue on queue branches). [proposed: agent]
- Jira: detail fetch before edit, summary and optional explicit description replacement; never flatten/replace rich ADF silently. Re-read updated timestamp before patch; reject stale snapshot. Jira update endpoint may not offer atomic compare-and-swap: disclose the residual race instead of claiming full concurrency safety. Transition re-fetches available transitions and issue status before submit; required fields not supported are reported and blocked. [proposed: agent]
- Every Jira preview returns a connection identity derived from site and account; write input carries that expected identity. The server takes one credential snapshot, rejects identity mismatch before validation/write and uses that same snapshot for all calls. Cache keys and favourite scopes include the identity. A site-A preview submitted after switching to site B must cause zero writes. [proposed: agent, independent-check correction]
- Brand icons: inline self-contained GitHub and Jira SVG in the existing Icon API, theme-aware monochrome; no new dependency. Rail pointer states keep the theme border; keyboard focus keeps a non-white accent outline. [proposed: agent]

## Cost and scope

Estimate: several hours (assumption; prior list/create integration took about an hour plus UI fixes). Highest risk is remote mutation ambiguity and repo mismatch during workspace creation. No feature silently cut; permissions unavailable become explicit disconnected/error states. Code can roll back to v0.86.0; remote changes made by an end user are not undone by plugin rollback.

Implementation budget: four hours before a mandatory checkpoint. If exceeded, stop with completed/blocked parts, tests and files; do not silently omit features. Saved device state uses revision-checked saves, retains existing data on conflicts, and reports failure. Recovery is manual retry/reload; no durable recovery guarantee for unsaved drafts. Abort release on any duplicate write or wrong-target action in tests (threshold: one); owner is the implementation maintainer. After release, one reported wrong-target/duplicate mutation triggers disabling further action development and recommending rollback.

Workspace prerequisite resolved: installed @getpaseo/client 0.16.0-beta.1 declares `PaseoWorkspaceCreateOptions` with optional `agent` (dist/index.d.ts:92-95), installed protocol declares checkoutSource in WorkspaceCreateRequestSchema, and official reference shows agent-free checkout. Keep the existing minimum; compile and verify against the isolated Paseo 0.18.1 runtime before release. Projects live read failed with INSUFFICIENT_SCOPES requiring read:project; implementation must show this without changing authentication.

## Design

```text
Tasks screen [changed]
  | saved view/favourite -> device task-views [new, scoped host/site]
  | read projects/preview -> RPC -> daemon gh/Jira -> vendor
  | confirm remote action -> RPC -> fresh validation -> vendor write [new]
  | confirm workspace -> Paseo SDK -> isolated local worktree [new]
      -> local task source link (partial failure reported)
Client/daemon boundary: validated Zod contracts; token remains server-side.
Daemon/vendor boundary: fixed HTTPS hosts/commands; errors redacted; no automatic write retries.
```

1. Safe defaults: read only until explicit action; bounded strings/arrays/IDs; empty owner means @me; no unbounded limits. No secrets in saved filters.
2. Contracts: additive optional fields and new RPCs/settings; old task storage and routes unchanged; old readers ignore new settings document.
3. Quality: individual calls under 20 seconds; no sequential 20+20 calls in one 30-second RPC. Preview/write requests have one total timeout budget; tests use controlled responses.
4. Reliability: no background mutation; confirmed result or explicit unknown outcome with Check result action. Reads refresh manually; no guarantee that remote data is live. Do not report write success based solely on command exit without validating response.
5. Threats: wrong repo/item (validated identifiers, server re-fetch); changed PR head (SHA match); forged transition (server fetch allowlist); secret leakage (existing site-bound request and scrubber); command injection (argument arrays); denial of service (bounded pages/timeouts); remote text instructions (display only, never executed); wrong host/site saved data (scope keys).
6. Context/container flow above; client composes UI, server owns vendor credentials and writes, Paseo owns workspaces.
7. Observability: inline error and result link; safe failure log without bodies/tokens; any duplicate remote write in testing blocks release.
8. Accessibility: WCAG 2.2 AA target, labelled icons and controls, preserved keyboard focus, no nested interactive row actions inside links, compact forms tested. Personal data: saved title/URL and view criteria on device until removed. Design references: orchestrator design/ADAPTATIONS.md, impeccable/WORKFLOW.md and craft-floor.md.
9. Experiments: none.
10. Missing: user-entered Jira credentials and optional project scope. Do not acquire/change credentials as part of development.
11. Empty projects/filters/favourites, invalid repo/key, stale head/status, permission denied, no supported merge method, no transitions, required fields, network error, unknown write outcome, duplicate click, source deleted, wrong repo and partial workspace link failure each have visible handling/tests.
12. Walkthroughs: favourited PR after deletion; Jira connection changed; apply filter after pagination; PR updated while merge modal open; Jira edited elsewhere; workspace created but local link save fails. Fresh server reads and scoped device state cover these at their owning layers.
13. Budgets: pages <=50 or disclosed bounded project max; saved views <=50, favourites <=200. Whole RPC under 25 seconds.
14. Growth: additional Jira editable fields or project writes only when requested; no speculative framework.

## Risks and mitigations

| Risk | Impact | Mitigation / check |
| --- | --- | --- |
| PR changed during review | Wrong code merged | head SHA match, failure test |
| Merge queue/timeout | Ambiguous result | REST response + recheck, never automatic retry |
| Jira concurrent edit | Lost changes | fresh timestamp check, changed fields only; disclose non-atomic residual race |
| Repo mismatch | Wrong PR checkout | exact normalized remote match before checkout, test rejection |
| Missing project scope | No projects | visible exact permission guidance, no auth mutation |
| Rich description loss | Data loss | preserve original unless explicit replacement selected |
| Source-link save failure | Duplicate workspace on retry | preserve created workspace id, retry only link save |

## Acceptance criteria

- Given Projects selected, list accessible projects for owner and show selected project items, empty/error states.
- Given saved filter, reapply all stored criteria with fresh pagination; remove it without changing task data.
- Given a favourite item, show it after reload in the same host/site scope and let user remove/open it.
- Given remote item, review destination and create an isolated workspace; wrong repo blocks PR checkout.
- Given Merge clicked, preview exact head/method; cancellation causes no write; changed head and permission denial fail visibly.
- Given Jira edit, preserve rich description by default; stale timestamp fails; successful patch changes only selected fields.
- Given Jira transition, show real allowed targets; unavailable/required-field paths refuse rather than guess.
- Given pointer selection, rail has no bright white border; keyboard focus remains visible. Source switcher displays proper service marks in dark/light layouts.

## Rollout and rollback

Run unit/boundary/browser suite, isolated Paseo screen checks and read-only GitHub checks. No live vendor writes during development. Release only after acceptance checks; rollback code to v0.86.0 on regression. New device record is harmless to old clients. Never delete worktrees or user settings during cleanup without approval.

## Parts

| Path | Operation | Why |
| --- | --- | --- |
| shared/connections.ts | change | projects, previews, merge, Jira updates/transitions |
| server/connections/{github,jira,register}.ts and tests | change | boundary ownership and response validation |
| shared/task-views.ts and tests | new | bounded scoped saved filters/favourites |
| client/task-{icons,saved-views,workspace,remote-actions}.tsx | new | focused UI ownership |
| client/task-hub.tsx, task-hub.browser.test.ts | change | projects/actions/saved views wiring |
| client/polish/web/sidebar-rail.ts and browser test | change | quiet pointer states and keyboard focus |
| README.md, CHANGELOG.md, package files | change | capabilities, limits, version |

### Presentation
- [x] Real GitHub/Jira marks and rail-state regression. Browser checks show real service SVGs, quiet pointer-selected border and visible accent keyboard focus.
### Remote reads and saved state
- [x] Projects/items and bounded device filters/favourites. Synthetic browser test saves views/favourites and loads project cards; scope helper tests isolate host/site; GitHub account participates in saved-state and list-cache identity. Live Projects reports missing read:project instead of changing authentication.
### Workspace and mutations
- [x] Destination preview, matching-repository PR checkout, source-link save recovery, merge and Jira forms. Synthetic tests cover exact reviewed SHA, refused/409 merge, no retry, changed Jira connection, stale edit, preserved description, allowed/unsupported transitions and explicit confirmation. Browser covers workspace SDK payload and both Jira operations.
### Verify and ship
- [x] Final typecheck and full suite after the last code change: 1,490 passed, 24 skipped; 192 files passed, 3 skipped, 8.82 seconds. Real Paseo 0.18.1 check: proper service marks, live merge preview with disabled unconfirmed submit, Projects permission state, compact width. No live remote writes.
- [ ] Release/install v0.87.0.

## Independent check

Independent: present after fixing one blocking identity gap and one must-verify SDK prerequisite; both applied, not re-checked. All other rubric items passed except note-level measurable reliability/budget gaps, now resolved above. Connection identity binding added to contracts/design/test scope. Installed 0.16.0-beta.1 types confirm optional agent and checkoutSource; real runtime verification remains part of the ship gate.

## Changes made

- 2026-11-30 03:38: all three implementation parts complete within the four-hour budget. Public RPCs/settings additions are compatible; existing Tasks storage and routing retained. README documents direct-merge limits, non-atomic Jira stale checks, bounded project browsing and credential prerequisites.
- Deliberate defect probes removed reviewed merge SHA, bypassed Jira identity and injected description clearing. All three corresponding tests failed; working code restored before the final suite.
- GitHub Projects live results could not be verified: current token lacks read:project. Jira live operations are unverified without credentials. These are explicit runtime prerequisites, not represented as passing live tests.

## Open questions

None requiring M: scope and safe defaults above implement the requested workflows without live test mutations. Credential/scope gaps are visible runtime prerequisites, not silently acquired permissions.
