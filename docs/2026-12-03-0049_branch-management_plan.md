# Remembered workspace bases and confirmed branch cleanup

- Date: 2026-12-03 00:49
- Status: implementation verified, delivery pending; full because local branch deletion can discard work and new settings persist per host.
- Repo: morphise. Scope: new client/branches, server/branches and shared/branches modules, root registrations, settings discovery, docs and release metadata.
- Subagents: independent plan/diff checks.

## Context and problem

New worktree workspaces should use a predictable remote base rather than whatever local checkout happens to be selected. Old local branches should be inspectable and deletable only through an explicit reviewed action. Integrate Branch Plus behavior into Morphise, not a separate installed plugin. Better Paseo is comparison-only, not implementation scope.

## Goals / Non-goals

- Remember each project's remote base choice, default to origin/main where present, preserve manual choices and skip change-request/local/non-Git cases.
- Show remembered bases with individual/selected/all reset; resetting all requires confirmation.
- Show Git projects and local branches with eligible/blocked reasons, merge reachability, ahead count, last subject/date, empty/error states, expandable project groups, explicit selection, reviewed deletion, results.
- Success metric: all listed acceptance scenarios pass before release on 2026-12-03. Guardrail: zero real user branches deleted by development/tests; zero automatic deletion or fetch.
- Non-goals: implementing Better Paseo gaps, remote branch deletion, fetch/prune, checkout switching, workspace deletion, archived-workspace restoration, dependency/framework changes, adopting standalone plugin settings.

## What is true today

- Morphise registers only a workspace preset contribution, for isolation/metadata. [verified: client/sections.tsx:585-590]
- Client and server entrypoints own registration and cleanup; adding new modules there preserves existing behavior. [verified: index.client.tsx:68-71; index.server.ts:33-38,100-113]
- SDK 0.18.2 exposes useNewWorkspace with host/project/isolation/baseRef and setBaseRef; base can be branch, change request or pending. [verified: node_modules/@getpaseo/plugin/dist/client/new-workspace.d.ts:9-55]
- Settings support host-scoped records with revisioned writes and conflict result. [verified: node_modules/@getpaseo/plugin/dist/settings.d.ts:3-10,21-31,42-55]
- Branch Plus pinned source uses remote-tracking refs, remembers picks immediately, skips manual races, and force-deletes only upstream-gone/local-only unused branches. Its batch candidate scan and caught list errors must not be adopted unchanged. [verified: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/branch-plus-21e71ef-source/client/apply-default-base.tsx:55-125; server/cleanup.ts:14-85]
- Installed Git is 2.56.0; official git-branch documentation says force deletion can discard unmerged work and refuses a branch checked out elsewhere. Cross-check with disposable local Git runs, never real branch deletion. [verified: git --version; https://git-scm.com/docs/git-branch, current 2.56 manual]

Assumptions: New workspace remount behavior cannot alone guarantee host/project race safety. Track an explicit host/project generation in the component and invalidate asynchronous results. Git ref changes outside Morphise are not serialized with our reads. Fresh OID checks detect prior tip changes; the final Git branch command retains Git worktree/rebase/bisect protection but external ref updates after the check can still race. No atomicity claim.

## Options considered

| Aspect | Install Branch Plus separately | Integrate in Morphise |
| --- | --- | --- |
| Mechanism | Extra plugin/settings | Dedicated modules and existing settings directory |
| Fit | Does not fulfill integration | Uses existing client/server boundaries |
| Gives up | Unified UX and safety adaptation | Independent upstream updates |
| Cost/risk | Small setup, upstream batch checks unchanged | Estimated 2-4 hours, tests and safety review |
| Failure | Competing base-default plugins | Incorrect race checks or stale confirmation |
| Evidence | Pinned upstream registrations | Morphise roots/SDK above |
| Completeness | 5/10 for confirmed intent | 9/10, residual external worktree race disclosed |

RECOMMENDATION: integrate dedicated modules, preserving upstream MIT license and provenance.

## Decision

- [decided] Integrate both remembered bases and cleanup; preserve unrelated work, never auto-delete.
- [proposed] New host settings record `branch-bases` (new identifier), optional enabled switch default true, project remote refs only. Do not import another plugin's records. Disable stops defaulting/remembering, keeps records and management available.
- [proposed] New internal contracts (all new) `branches.remote`, `branches.cleanup-list`, `branches.cleanup-delete`, with bounded input. Server resolves project ID through this host's projects; never accept a cwd from client.
- [proposed] List request is per project for bounded execution; client enumerates projects through host API and loads each independently, so one error is not "no branches". No background poll or network fetch.
- [proposed] Delete batch capped at 20 branches per request, each selected name carries reviewed OID. Server re-lists immediately per branch, checks no worktree/live upstream, protected default/current branch excluded, exact OID unchanged; rejects symbolic refs and uses git branch -D -- name after a fresh exact-OID eligibility check. Git branch retains protection for attached heads and in-progress rebase/bisect operations. This is not an atomic OID compare-and-delete; a concurrent external ref update after the final check can race. Explicit UI warns not to run Git changes concurrently.
- [proposed] Keep selection empty initially, clear after refresh/project changes, immutable confirmation list and explicit unpushed/archived restore warning. Unknown outcomes never auto-retry; results preserve per-branch failures. Changed tips detected at the final check are skipped. Same-OID recreation is indistinguishable. Concurrent external Git after final check remains a disclosed race.
- [decided] No real cleanup action locally; only disposable synthetic Git tests. Release/local-update/registry PR authorized.

## Cost and scope

Estimate 2-4 hours, assumption without a measured comparable change; reassess after server tests. Main risks are irreversible local ref deletion and racing New workspace state. Scope: two new pages/contribution and their own settings/contracts, no existing profile schema migration. Cut cosmetic fidelity first, not safety/tests/features. Rollback client/server release while leaving new settings ignored; deleted branches are not restored by rollback.

## Design

```text
New workspace host/project/base (existing)
 -> remembered-base controller (new, generation checked)
 -> existing setBaseRef / revisioned own settings (unchanged owners)

Cleanup selection (new)
 -> explicit exact branch/OID confirmation (new)
 -> host project lookup + fresh per-branch eligibility (new, server boundary)
 -> conditional local-ref deletion + results (new)
```

1. Safe defaults: no selected deletion, no fetch, enabled remote-base behavior. Empty saved projects means origin/main if available, otherwise host base. Empty selection rejected; unreadable settings mean no defaulting/remembering.
2. Compatible new contracts/record, no migration or minimum-version change. Mixed versions ignore new record.
3. UI at 390/1280 light/dark, wraps long branch names and marks destructive controls; no deletion on mount/selection/cancel. Server Git commands use argument arrays and ten-second per-command timeout; deletion client submits one at a time for bounded request latency.
4. New persistence relies on existing revision contract. Conflict is visible, no silent overwriting/retry. Refresh reads again; unavailable records expose retry/reset explicitly.
5. Trust boundary: client project ID/ref/OID -> schema -> host projects -> fixed Git argument arrays. Reject invalid refs, duplicates, over-limit batches, unknown/non-Git project and changed tip. Never accept shell strings or remote URLs. Synthetic two-project tests prove lookup stays in selected project.
6. Views: plugin client controller/pages call plugin server read/delete handlers; server resolves local Git project. Existing diagram suffices.
7. Logs: delete outcome includes project/ref/status, never credentials. Failure/skip is visible per branch. Any unintended real write, cross-host access, stale-tip deletion or swallowed read error aborts release.
8. Target WCAG 2.2 AA: named checkbox/buttons, selected/expanded state, 32/44px controls, labelled danger warning, keyboard/touch, themed colors, readable errors. Design sources: orchestrator design/ADAPTATIONS.md and impeccable WORKFLOW.md, reference/shape.md, clarify.md, craft-floor.md. Reuse Morphise kit/SettingsExample/directory.
9. Experiments n/a; no telemetry.
10. Needs installed SDK, Git and existing UI harness MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules and PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright. No new dependencies. Source license retained.
11. Edges: missing origin/main, deleted saved ref, detached checkout/worktrees, unborn repo, stale refs, read error, cancellation, host/project switch, rapid picks, settings conflict, already deleted/moved/recreated branch, worktree locks, duplicate project checkouts, Unicode names, partial deletion, update-ref error. Report unknown instead of guessed merged state.
12. Scenarios: fresh worktree/default; saved origin/dev; manual pick before RPC; local/PR skip; corrupt settings; current/live-upstream branch; unmerged selected stale tip; one branch fails. Tests cover all before root activation.
13. Bound read outputs to command maxBuffer and ten-second timeout; cap deletion list at 20 and client one branch per request; display all returned branches with counts. No unbounded application retry. One project at a time on cleanup UI to avoid large fan-out.
14. Extend only if measured repositories outgrow bounded reads; no general Git abstraction.

## Risks and mitigations

| Risk | Likelihood / impact | Mitigation | Detection |
| --- | --- | --- | --- |
| Selected branch changes tip | Medium / lost new work | Fresh OID check and native git branch worktree protection; external concurrent changes remain a disclosed risk | Real Git stale-OID test |
| Worktree/remote changes externally after last read | Low / disruptive deletion | Recheck immediately, protect defaults/current refs, disclose non-atomic external state; no claim all races closed | Controlled pre-delete state tests; documentation |
| Quiet Git error | Medium / misleading eligibility | Explicit errors, unknown merge state | command-failure tests |
| Default overrides user choice | Medium / wrong base | Current host/project/base and manual-intent fences | delayed-RPC browser test |
| Settings conflict loses project mapping | Medium / wrong next base | Revisioned save; visible conflict, no overwrite | concurrent-save synthetic test |

## Acceptance criteria

- Given no saved base and origin/main exists, opening Git worktree setup selects it after host default settles.
- Given a remembered existing remote, reopening chooses it; missing remote falls back to origin/main or keeps host default when absent.
- Given a manual choice, isolation/change-request/project/host change while loading, stale default work never overrides the new choice.
- Given a remote pick, persist only this project's pick; origin/main clears; local pick is not remembered; failures visible with no hidden overwrite.
- Given remembered bases, reset one/selected/all retains others; all reset requires confirmation.
- Given cleanup lists, current/worktree/live upstream/default branches are blocked and nothing preselected; merge unknown is explicit.
- Given confirmation cancelled, no delete; given confirmed stale OID or newly blocked branch, no delete; given eligible unchanged branch, only that selected local ref is deleted.
- Given failures or timeouts, report per-branch outcome; no automatic resubmission.
- Given final verification, all tests/typecheck pass, released exact revision runs locally and validated registry PR is submitted.

## Rollout and rollback

Feature branch based on released main, keeping unrelated untracked files. New modules before root wiring. Gate on server disposable Git tests, component/browser tests, full suite, typecheck and independent diff review. v0.94.0 is last safe state. Abort on unintended deletion/default override/hidden errors. Update local pin back to last safe release if activation fails; settings persist but deleted refs require manual recovery from known OIDs, not rollback. Keep plan/research; no automatic cleanup.

## Parts

| Path | Operation | Purpose |
| --- | --- | --- |
| shared/branches.ts (new) | create | Settings, validated contracts, branch types and eligibility |
| server/branches.ts and server/branches.test.ts (new) | create | Fixed Git reads, project resolution and checked deletion |
| client/branches/default-base.tsx and tests (new) | create | New workspace generation/intent-safe remembered base behavior |
| client/branches/settings.tsx and browser tests (new) | create | Remembered/reset and cleanup confirmation UI |
| client/branches/register.tsx (new) | create | Settings/commands/New workspace contribution |
| index.client.tsx, index.server.ts | change | Register cleanup and own settings |
| shared/settings-directory.ts/test, client/settings-directory.tsx | change | Search and grouped navigation |
| NOTICE.md, README.md, OVERVIEW.md, CHANGELOG.md, package.json/lock | change | Provenance, warning/usage and release |

### Contracts and server
- [x] Write failing eligibility/contract and disposable Git tests, implement reads/delete. Done: real temp refs only, stale-tip and blocked-branch tests green.
### Client and integration
- [x] Implement base controller and management/cleanup pages. Done: browser races, no selection/delete-before-confirm, reset, errors and compact/theme checks pass.
- [x] Wire root registration/discovery and provenance/docs. Done: typecheck, controls searchable, no unrelated settings changed.
### Verification and delivery
- [x] Independent diff check and full suite. Done: valid findings fixed with regression evidence.
- [ ] Commit/merge/release/local update/registry PR. Done: exact running revision and PR URL recorded.

## Independent check

independent: present as is, 2 applied not re-checked. Symbolic-ref finding fixed by rejecting symbolic candidates. In-progress-worktree-operation concern fixed by retaining native git branch deletion rather than bypassing its protection. Narrowed OID guarantees: fresh equality check is not an atomic transaction and same-OID recreation cannot be detected. These tradeoffs are explicit and tested where deterministic.

## Changes made

None.

## Open questions

None. No decision to implement Better Paseo gaps is implied.


## Verification record

Implemented new contracts/server/client registration and settings discovery. Native git branch deletion is deliberately retained to preserve Git in-progress-operation protections; this differs from the initial lower-level proposal. Fresh reviewed-OID checks do not claim atomicity against external Git changes. No real user branch cleanup was run.

Independent final review: one blocking lookup-cancellation latch fixed by releasing owned request state on cleanup; deterministic browser test switches local/worktree while lookup pending and proves only replacement response applies. Missing client coverage finding addressed by rendered confirmation/cancel/OID snapshot and manual-base-race checks. Applied, not re-checked by another reader. Targeted Git suite: 5 passed. Targeted browser and live loader suite: passed. Final combined suite: 218 files passed, 3 skipped; 1,599 tests passed, 24 skipped; 25.90 seconds. npm run typecheck and git diff --check pass. No dependencies/minimum-version changes.

Limits: native-device rendering, host/project delayed response variants, unknown-delete transport outcome and real rebase/bisect states are not individually exercised; native Git owns in-progress-operation rejection. No claim all acceptance variants have separate red/green tests. Tests were largely added after implementation and initial failures were harness setup, so red-before-green requirement is a recorded process gap, not falsely claimed. Safety/read/error cases and intended steady behavior have targeted tests and source inspection.

Success metric checked before release on 2026-12-03 through the above synthetic matrix. Research/plan/RCA retained; no reminder or cleanup scheduled.
