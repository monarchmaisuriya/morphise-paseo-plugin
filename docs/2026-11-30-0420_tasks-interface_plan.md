# Refine Tasks remote-list interface

- Date: 2026-11-30 04:20, system clock.
- Status: implemented and verified; v0.88.0 release pending. Final combined suite: 1,494 passed / 24 skipped, 195 files passed / 3 skipped, 12.10 seconds. Full because this changes user-facing navigation and repeated list components. M requested UI/UX improvement using the design skill and autonomous completion.
- Scope: client/task-hub.tsx, new client/task-list.tsx, client/task-projects.tsx, task-hub.browser.test.ts, docs/version files. No server contracts, credentials, remote mutations or sidebar changes.
- Subagents: independent plan check only.

## Context and problem

M's screenshots show GitHub/Jira lists where every item has a second, full-width “Actions for…” row. Those buttons stretch and centre their content because the generic Button is mounted in a vertical container. Text status output is unstructured, empty space dominates and dates sit far from content. [verified: client/task-hub.tsx:71-106; M screenshots]

## Goals / Non-goals

Provide a scan-friendly work list that retains all existing remote actions. Success: at 1200px screen width, a standard remote item occupies <=88px and its action button sits on the same horizontal row. Guardrails: no horizontal overflow at 390/700/1440px; zero remote writes during design verification. Check before release on 2026-11-30.

User/job: M scans personal GitHub and Jira work to choose what needs review, repair or a workspace next. Title and attention-bearing status lead; repository/key and ownership support identification.

Non-goals: new data fields, sorting, features, authentication changes, reintroducing saved views, changing merge/Jira safeguards, sidebar restyling, changing the local task board's information model.

## What is true today

- GithubRow wraps a link then a padded full-width Button, and Jira does the same. [verified: client/task-hub.tsx:73-78,106]
- Header search and source selector already use real service marks. [verified: task-hub.tsx:177-181; task-icons.tsx]
- GitHub toolbar shows item tabs, state tabs, count and refresh without a flexible spacer; Projects still shows stale PR count/state controls. [verified: task-hub.tsx:56-67]
- Existing IconButton supports accessible label and tooltip and retains a >=24px target; shared Dropdown provides an anchored menu. [verified: client/ui/kit.tsx:135-168,411-439]
- Current remote operations are handled by RemoteAction and TaskWorkspace; these remain unchanged. [verified: task-hub.tsx:184-186]

## Options considered

| Aspect | Shared compact row (chosen) | Styling current separate actions |
| --- | --- | --- |
| How | Link and trailing action are siblings in one row; aligned metadata columns | Reduce margins around the existing second button row |
| Correctness | One layout owner for GitHub/Jira/Projects | Repeated divergent fixes |
| Cost/risk | New presentational component, no service change | Small diff but leaves structural waste |
| Completeness | 9/10 | 4/10 |

RECOMMENDATION: shared compact row because the root defect is the separate action region, not just its padding.

## Decision

- Use a shared RemoteListRow with title/subtitle, icon/status, optional aligned metadata cells, updated date and a trailing ellipsis IconButton. Entire content area remains a link; action button is a sibling, never nested. The existing action chooser still exposes all workflows. [proposed: agent]
- URL and action are optional: project drafts/missing URLs render plain non-navigable content; draft items never acquire remote actions. [proposed: agent, independent-check correction]
- Desktop >=900px available list width: fixed-width status columns for checks, review, merge readiness; Jira priority/assignee. Smaller layouts fold these into readable inline metadata. Title truncates with full accessible name; narrow title may use two lines. [proposed: agent]
- One 48px compact toolbar row (wrap only when needed), item tabs left, context/state controls grouped, count/refresh right. Projects hides PR state/count, uses the same row component for its items. Page footer displays item range/total where known, quiet Previous/Next controls. [proposed: agent]
- Keep theme tokens, 4/8/12/16px rhythm and semantic icons. Replace raw enum phrases with “Checks passed”, “Changes requested”, “Conflicts”; keep unknown explicit, not green. No celebratory animation, gradients or cards. [proposed: agent]
- Scope pointer-focus styling only to the Tasks screen: no bright pointer outline, accent focus-visible for keyboard. Do not globally remove focus. [proposed: agent]

## Cost and scope

Budget: two hours; if exceeded, checkpoint with evidence and no silent feature cuts. Main risk is losing metadata or action reachability; browser assertions check both. Additive component only; undo by installing v0.87.2. No stored-data change.

## Design

```text
Tasks screen
  search + source + New (unchanged workflows)
  service toolbar [changed: compact grouping]
  shared remote list [new]
    link: icon -> title/subtitle -> status columns -> updated
    ellipsis: existing action chooser (sibling of link)
  pagination [changed: quiet, aligned range/context]
```

1. Defaults/contracts: existing RPCs and stored data unchanged; responsive breakpoint only, no new settings.
2. Compatible UI change; accessible action labels retained even though visible text becomes ellipsis.
3. Quality: rows <=88px at desktop; action centre aligned with row; no overflow at 390/700/1440px; tests verify long content, empty/error/loading and Projects.
4. Reliability: n/a, no new persisted data or network operation. Preserve query/error behavior.
5. Threat model: no new trust boundary; vendor strings remain Text, never HTML. Row click opens the existing URL, not an automatic write.
6. Component flow above.
7. Failure signal: browser page errors/layout assertions; one inaccessible action or overflow blocks release.
8. WCAG 2.2 AA target: theme foreground/muted text, semantic status icons plus words, labelled 32px menu target (40px compact), visible accent keyboard focus and predictable tab order. Check dark/light and narrow/wide renders. No additional personal data.
9. No experiments.
10. Existing SDK/UI and isolated Paseo 0.18.1 for renders; no dependency installation. Jira screenshots/fixtures use synthetic data; no production writes.
11. Empty/no checks, unknown mergeability, missing assignee/date, long unbroken titles, absent labels, many status groups and permission errors retain visible fallbacks. Hover actions never disappear for keyboard/touch.
12. Walk GitHub PR, issue, Jira assigned/group, Projects card, long title and disconnected state through shared component.
13. Width breakpoint uses measured container width, not whole screen; fixed columns shrink out below 900px so sidebar does not create overflow.
14. No speculative design framework; only shared list primitives for the three existing remote views.

Design sources: orchestrator references/design/ADAPTATIONS.md, impeccable/WORKFLOW.md, reference/layout.md, reference/polish.md and reference/craft-floor.md. Copied tool launcher/detector commands are not run per ADAPTATIONS; inspect source, actual render and browser geometry instead.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Lost metadata | Full metadata carried in responsive columns/inline detail and accessible names |
| Nested controls | Link and action are sibling elements; browser tests assert structure |
| Too-dense mobile | Two-line title and wrapping support; 40px action target |
| Misleading status | Semantic mapping with explicit unknowns; tests for failure/conflict |
| Focus removal | Tasks-only web selector for focus:not(:focus-visible); keyboard outline test |

## Acceptance criteria

- GitHub/Jira rows show one trailing icon action in the same row, no second full-width action strip.
- PR checks/reviews/merge readiness and Jira assignee/priority remain visible in aligned columns or compact inline details.
- Toolbar/heading/list/footer share consistent edges and spacing; Projects hides PR-only state/count.
- Search, source switching, create, workspace, merge and Jira operations remain reachable and retain safeguards.
- 390/700/1440px dark/light layouts fit with long text; pointer focus is quiet, keyboard focus remains visible.
- Removed Saved views feature stays absent.

## Rollout and rollback

Test first, isolated real-app read-only render checks, full suite/typecheck, release/install per standing request. Roll back to v0.87.2 on one observed action-reachability/overflow regression. Keep old device records untouched. Update registry PR only after release, not before.

## Parts

| File | Change | Why |
| --- | --- | --- |
| client/task-list.tsx | new | shared rows, status cells and responsive column geometry |
| client/task-hub.tsx | change | toolbars, rows, pagination, scoped focus |
| client/task-projects.tsx | change | consistent compact project items |
| client/task-hub.browser.test.ts | change | geometry, responsive/semantic/focus assertions |
| README.md, CHANGELOG.md, package files | change | user-facing layout and version |

- [x] Write failing row/action geometry test and implement shared row. Original failed on separate action-strip alignment; new row passes same-centre, <=40px action width and <=88px desktop height assertions.
- [x] Refine toolbars, pagination and project rows; retain workflows. Real app showed 65px row and 32px inline action, no page errors. Source header now responds to available container width.
- [x] Verify synthetic dark/light widths 390/700/1440 plus real app render, typecheck/full suite. Final full suite: 1,492 passed / 24 skipped, 194 files passed / 3 skipped, 10.82 seconds. Browser tests explicitly executed with MORPHISE_UI_RUNTIME and PLAYWRIGHT_MODULE.
- [ ] Release/install v0.88.0.

## Independent check

Independent: two must-verify findings applied, not re-checked. Shared row now supports nullable URL and optional action for project drafts. Release verification explicitly runs `MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright npx vitest run client/task-hub.browser.test.ts`; require 1 passed, not skipped. Added explicit user/job sentence. Other criteria passed.

## Changes made

- 2026-11-30: shared compact row, semantic statuses, service marks in metadata, grouped toolbars, compact footer, container-aware header and narrow title/date layout implemented. Existing remote actions/confirmation safeguards retained.
- 2026-11-30: M added sidebar-colour failure to the task. Saved profile explicitly set #000000 while Restyle was unset/off; web.register.ts required nativeStyle design before passing sidebar colour. Removed that unrelated gate at activation owner, preserving selected-theme identity checks. Painter now runs immediately, not only after DOM changes. Added selection-rule and browser lifecycle tests. Isolated real Paseo 0.18.1 confirmed #000000 with Restyle off. No real user settings were changed.
- 2026-11-30: M requested a highly customisable bottom status-bar plan. Separate feasibility-first plan saved at docs/2026-11-30-0420_bottom-status-bar_plan.md; global bar not claimed implemented. API insertion point, app memory and generic CLI-update readings remain unverified and must be resolved before build.
- 2026-11-30: M requested a device setting that folds workspaces/chats outside a configurable activity window under Show more (24 hours default). Added recentActivityOnly/recentActivityHours to the existing device record and pure recency/folding rules. Integration occurs before capRows at the group renderer, not at data filtering, retaining counts and Show more recovery. Existing protected rows, running rows, pinned workspaces and active row bypass folding. Fields/hooks use current SDK snapshots; fallback for absent/invalid timestamps is old, not fabricated recent. No data deletion. Scope additionally includes shared/recent-activity.ts/tests, shared/view-state.ts, client/sidebar-view.tsx and sidebar-information.browser.test.ts. Unit boundary tests and actual sidebar browser test pass; final combined suite passes. M authorised autonomous completion in the same request.

## Open questions

None; apply the requested design improvement without changing remote behavior or service access.
