# Make current and previous steps easy to distinguish

Status: autonomous task scope approved; full because user-facing behavior changes. Session mode minimal, execution mode autonomous.
Base: a69ef7ac5328b2ca3cca2129afdee141cdbefc9d. Branch clear-steps-ui.

## Goal and constraints

Make the Steps card understandable at a glance. Its default state must answer whether this request has recorded steps. Earlier tasks remain available but must not look like current progress. Preserve the released freshness, clearing, cache and workspace-artifact rules. No changes to task storage, agent tools, active sessions or other cards. No new dependencies, colors or typography system.

Done means: old tasks hidden until View previous steps, no historical progress bar, no raw ISO date or full source request on the initial view; source details available by keyboard disclosure; current list progress unchanged; loading/partial/unknown source distinguished; browser checks narrow/wide and dark/light; full suite/typecheck; independent review.

Approved actions: local changes; commit/push clear-steps-ui; open and merge its pull request into main; publish v0.225.2 and update the existing local morphise plugin to that tag. Never restart the daemon or agents.

## What is true today

The current card combines a Last recorded count, warning paragraph, raw timestamp/source prompt and progress bar in one expanded region. That still makes historical work compete with current work. [verified: /Users/monarchmaisuriya/Experiment/morphise-clear-steps/client/activities-panel.tsx:453-472; supplied screenshot]

Existing Section/Group/TextButton/Reveal primitives supply the Activities layout and keyboard controls; use them rather than introduce a new component system. RichText preserves full text when expanded. [verified: /Users/monarchmaisuriya/Experiment/morphise-clear-steps/client/activities-parts.tsx:25-30,47-49,83-119]

## Options / decision

| | Nested historical disclosure | Shorten warning only |
| --- | --- | --- |
| Behavior | Current status first; history opt-in; source details second | Same dense structure, fewer words |
| Cost / risk | 2 files plus fixtures; no data change | Smaller but old progress remains misleading |
| Reversible | Code rollback | Code rollback |
| Completeness | 9/10 | 5/10 |

Decision: nested historical disclosure. Hide the generator of visual confusion, not evidence: historical task status is still readable when requested.

## Design

- Current snapshot: existing Steps header/count/progress and task rows. One short note: Updated by the agent. No unconditional provenance paragraph. A Task list details disclosure holds source request and human date.
- Previous snapshot: visible Steps card with No current steps and short sentence These steps belong to an earlier request. A View previous steps button toggles older tasks. No progress bar in historical mode. Expanded historical list says Previous steps and the completed/cancelled counts; its unfinished rows say Not finished, not reported in progress. Source request/date move behind Task list details.
- Unknown source: Saved steps, source unknown; no assertion that the list is definitively from a previous request. Preserve expandable saved list and explicit incomplete history.
- Empty: No steps yet or No current steps if explicitly cleared. Partial: Step history incomplete, not false absence.
- State belongs to the recorded snapshot identity so a new list does not inherit old expansion. Source identity/date missing means no fabricated date; invalid dates are not rendered as ISO. Existing tokens, 44px compact controls and native primitives. WCAG 2.2 AA keyboard/reflow checks using browser fixtures; no native-device claim.

Contract/auth/migration: n/a, presentation-only. Reliability: no RPC changes; verify existing event/rebuild tests. Failure handling stays unchanged. Private source prompt remains available only locally in the same scoped UI; no upload. Rollback code only, no persisted data change. Success metric: screenshot fixture clearly says no current steps before any historical list; guardrail: no regression to current-list controls or cross-workspace artifacts. Check at final verification. Estimated effort assumption 1-3 hours, uncertainty browser fixture state interactions.

## Parts and tests

1. Failing-first browser case for no-current default, previous disclosure, no historical bar/ISO and source details; implement local Steps presentation in its current owner.
2. Current/partial/unknown and keyboard/reflow regression suite; screenshot inspection. Full tests/typecheck/diff.
3. Independent review, fix findings with tests, update docs and report.

Expected files: client/activities-panel.tsx, client/activities-panel.browser.test.ts and fixture, README.md. Shared contracts and server files excluded.

## Independent check

Independent plan check: no blocker, three must-verify items applied. Confirmed-previous requires both differing known request identities; otherwise display Saved steps. In-place replacement test verifies history and source-detail disclosures reset. Empty copy explains how lists appear without implying every request needs a list. Current-list show-all state is bound to source request identity.

## Run state

| Part | Status | Proof |
| --- | --- | --- |
| Presentation | passing | Browser current/previous/unknown/partial cases pass |
| Tests and visual check | not passing | Browser/typecheck/diff pass; full suite running |
| Review | passing | Independent review findings confirmed, fixed and browser-tested |

Steering: none.

## Changes made / decisions

Use the existing safe task provenance and only change presentation. No automatic interpretation of whether a later request semantically continues an old plan.

Initial browser regression failed because No current steps was absent. After presentation changes, browser suite and TypeScript pass. Added explicit unknown-source and in-place replacement cases; final run pending.

VERIFY: browser suite including source-ID replacement and keyboard disclosure PASS (exit 0), /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/clear-steps-browser-final.log. TypeScript PASS (exit 0), clear-steps-types-final.log in the same folder. Diff check PASS. Screenshot inspected at 390px: No current steps with one short sentence and View previous steps; no old task rows, progress bar or raw timestamp in the initial card. Screenshot: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/activities-fixes-screenshots/steps-previous-390.png. Synthetic fixture content, not live user work.

Independent code review: two findings independently confirmed and fixed. Disclosure identity includes source identity/request and ordered task text, so status-only updates preserve the user's choice while renamed/replaced lists close it. New history/details controls use explicit 44px compact height without altering unrelated shared buttons. Browser asserts both rendered targets and same-request replacement; PASS in clear-steps-browser-review-fixed.log. Applied and regression-tested, not re-reviewed by another reader. Final post-fix full suite required.

## Parked

None. Keep source history, existing artifacts and worktrees unchanged.

## Shipping checklist

- [ ] Commit and push clear-steps-ui; open its pull request.
- [ ] Merge that pull request into main after final verification. Repository workflows, hooks and deployment records returned zero; Pages disabled.
- [ ] Publish v0.225.2 at the merge commit.
- [ ] Update only local morphise with `paseo plugin update morphise --ref v0.225.2 --home /Users/monarchmaisuriya/.paseo --json`; verify ready/running and unchanged daemon PID/start time.
