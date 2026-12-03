# Bottom section order and inset headers

Status: implementation verified; delivery in progress. Compatible device-only settings addition and optional cross-plugin slot contract.

## Outcome and decisions

- [decided] Bottom headers use inset rounded surfaces without outline borders: 36px desktop, 44px compact, 8px horizontal inset/radius and 4px separation. Shortcut tooltips remain; title tooltips are suppressed only within Morphise. Reason: equal header geometry without removing action guidance.
- [decided] Settings > Sidebar > Bottom sections provides Move up/down controls. A separate device settings document preserves section order independently from older sidebar writers. Reason: ordering must survive reload and other settings saves. [verified: shared/sidebar-sections.ts; client/device-choices.ts:41-64]
- [decided] React orders keyed owned slots. Botwise moves its own live body to the optional Bots slot; without it, prior placement remains. Marked external sections opt into matching slots with original-parent restoration. No cloned bodies or extra chat subscriptions. Reason: keyboard order and visual order must agree without manual movement of React-owned Morphise children. [verified: client/sidebar-view.tsx; ../botwise/client/rail-lift.ts:60-64]
- [decided] Missing saved sections retain their position; new registered sections append. External IDs are unique lowercase hyphenated identifiers, at most 100 characters. Reserved built-in IDs cannot be claimed by external sections. Native Botwise placement is unchanged.

## Scope, cost and rollback

Two local plugin repos: Morphise settings/schema/sidebar adapter/tests/docs and Botwise optional placement hook/tests/docs. No Paseo source edits, provider changes, data migration or auth changes. Estimated budget: 1-2 hours. Main risks: lifecycle cleanup, overflowing headers, stale revisions and incompatible Botwise version. Roll back both plugin refs to preceding releases; settings may remain unused without deletion. Bots ordering requires the companion Botwise release.

## Parts and acceptance

- [x] Rounded headers and title-only tooltip suppression; preserve shortcuts and standalone placement.
- [x] Validated device order helpers and settings controls; preserve missing entries and report failed writes.
- [x] Runtime checks: actual settings save/reload/failure; actual sidebar keyed reorder retains fold state; future slot discovery/restore; Botwise slot move/removal/React cleanup.
- [x] Full plugin suites, typechecks, whitespace and documentation.
- [ ] Exact-ref local updates, releases and validated registry PRs.

Success metric: same header geometry and no unwanted title tooltip; saved order equals rendered/focus order after reload. Check against browser fixture on 2026-12-03. Physical native-device testing is not performed.

## Verification and changes made

Settings browser test passed initially, so it is not claimed red-first. Deliberate no-op move mutation failed the helper test with the expected order mismatch; restored original line and helper/integrated browser tests passed (3 tests). Full Morphise browser-enabled suite: 1,693 passed, 11 skipped. Full Botwise suite: 217 passed. Both typechecks and whitespace checks passed. Rendered Quick Chat/Reminders fixture inspected; Bots geometry and title-only tooltip suppression checked by browser assertions, not a combined real-plugin screenshot. No independent fresh-reader pass performed for this slice. Physical native-device and exhaustive Steps transitions remain unverified. All historical unrelated untracked documents remain untouched.
