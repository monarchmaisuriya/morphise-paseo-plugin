# Sidebar metadata grouping and interaction audit

- Status: implemented and verified; prepared for v0.90.2 release. Full because this changes user-facing rows.
- Scope: sidebar metadata components, row/detail browser tests and documentation. No production writes, agent execution, vendor requests, stored-schema changes or releases.

## Context and evidence

Branch and AheadBehind are separate entries in a flex-wrap metadata list, allowing a long branch to strand its count on the next line. Labels can wrap internally, and services/branches truncate without exposing a full hover label. [verified: client/sidebar-view.tsx:686-775,1006-1007]

## Decision and alternatives

Keep one branch/sync group: branch text shrinks and truncates, while explicit to-push/to-pull values remain together. Add full-value hover/keyboard tooltips to truncated metadata; details keep full strings. Preserve independent branch visibility and sync visibility when titleSource already shows branch. Do not remove any enabled information or introduce fixed workspace IDs. Labels remain bounded single-line values, with the full label list accessible in details/tooltips.

Hiding sync counts rejected because it loses information. Enlarging rows alone rejected because it preserves orphan wrapping. Existing metadata components retained; their layout owner changes.

## Risks and mitigations

Long numbers on narrow layouts can still consume space: validate both-direction and large-counter cases, and allow the whole Git group to wrap as a unit. Missing Git data must not fabricate zero/clean state. Hover actions must not shift row height. Tooltips must work on keyboard focus. Native render unverified unless a native runtime is available.

## Test matrix and acceptance

| Scenario | Required observation |
|---|---|
| Branch + ahead / behind / both | Same baseline, explicit labels, branch shrinks first |
| Long branch / long labels / services | No overflow; full value reachable |
| Missing/zero Git data; branch as title | No invented state, no duplicate branch |
| 280/360/500 px sidebar; light/dark | No horizontal overflow or overlapping controls |
| Preview/runtime/reminder/PR/diff together | All enabled information retained |
| Pointer, keyboard, selected, inactive | Stable row geometry, usable details and focus |
| Isolated real daemon | Plugin running, synthetic Git workspace rendered, screenshots and page errors inspected |

## Parts

- [x] Reproduce and pin grouped Git metadata in the real component browser regression.
- [x] Group Git metadata, clarify labels and harden truncated metadata interactions.
- [x] Test isolated daemon with synthetic workspace and light/dark widths.
- [x] Run full suite and report exact checked/unverified scenarios. Final: 1,504 passed, 24 skipped; typecheck and diff whitespace check passed. [verified: sidebar-metadata-final-tests.log]

## Budget, rollback and limits

Budget: two hours (estimate). Revert local functional diff to undo; no data migration. Existing worktree reused on a new feature branch. No commit/push/release requested in this task. Use a new isolated daemon home and synthetic repository; never restart the normal daemon. Only scenarios in this matrix can be claimed tested, not every possible application state.

## Independent check

Independent code check: found action overlay/content overlap and incomplete keyboard/full-value tooltip access. Fixed with stable action column, explicit wrapping tooltip mode and full row accessible metadata plus keyboard-opened details. Regression now asserts action/content non-intersection and unchanged focus height. Applied, not independently re-checked.

## Changes made

Implemented grouped Git metadata and explicit labels; hardened long labels/services tooltips; removed empty preview row; reserved stable action width. Real isolated Paseo 0.18.2 running on 6903 with synthetic local upstream one commit behind. Light/dark and three sidebar resize settings checked; no page errors; same-baseline/no-overlap and focus height verified. Keyboard details opened/closed, full branch/sync text verified. Final tooltip check showed white-space normal and overflow visible. No normal daemon changes.

Fixture checks: 280/360/500 px all-metadata overflow, 280/360/700 px branch/count baseline, ahead-only/behind-only/both/zero/missing Git, PR/diff, preview/runtime/reminder, remote same-ID isolation, filters and action confirmations. Full suite before final hardening: 1,504 passed, 24 skipped. Final rerun required. Native runtime and a complete touch-device matrix remain unverified; do not claim every possible scenario.

## Open questions

None.
