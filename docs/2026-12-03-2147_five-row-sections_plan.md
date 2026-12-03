# Five-row bottom-section viewports

Status: done.

## Scope and decision

Show five standard chat rows before scrolling when height permits, across Quick Chats, Bots and shared secondary sections. Preserve fold state, ordering, shortcuts, semantic colors and 8px bottom margin. Short windows remain bounded and leave workspace scrolling. No Paseo source edits.

Existing limits were Quick Chats default 3 rows / 35% sidebar cap, shared bodies 180px, Bots measured default 3 rows / 40% window cap and shared stack 45%. [verified: shared/quick-chat-sidebar.ts; client/sidebar-accordion.tsx; client/sidebar-view.tsx; ../botwise/shared/bots.ts; ../botwise/client/bot-chats.tsx read before changes]

Decision: Quick Chats default 5 with 50% cap, shared bodies 260px, stack 60%, Bots measured 5 with 50% cap. Existing saved 3 becomes 5 through versioned migration; other custom counts stay. A previous intentional 3 cannot be distinguished from the old default; it becomes 5 and can be changed back in settings. No data deletion. External sections are bounded but arbitrary provider row heights are not guaranteed to equal 52px.

## Acceptance and evidence

- [x] Quick Chat scroller measures 260px for five 52px rows on tall fixture; age filtering/all-chat scrolling and short viewport/workspace minimum checks pass (4 focused tests).
- [x] Bots viewport equals sum of five actual measured row heights plus gaps; short-window and lifecycle regressions pass (21 focused tests).
- [x] Defaults/migration tests prove 3 becomes 5, other counts and settings preserved. Both typechecks and whitespace passed before final release metadata.
- [x] Full suites, final typechecks/whitespace, exact-ref local updates and validated registry submission.

Deviation: the shipped build removes the Quick Chats and Bots row-count settings instead of migrating 3 to 5; both viewports are fixed at five rows. The stored count stays valid in the settings schema and is no longer read, so no migration or data change is needed.

## Changes made

- Verification: Morphise browser-enabled serial suite 1,681 passed, 24 skipped, 0 failed; Botwise browser-enabled suite 217 passed. Both typechecks and `git diff --check` pass. In a parallel full run, `client/details-panel.browser.test.ts` timed out once; the same test fails identically on the unchanged previous commit, passes 3 of 3 alone, and its bundle reaches none of the changed files, so it is a load-timing flake outside this change.
- Botwise v2.10.10 (c2d2fa2) is released, merged to main, running locally and pinned by registry PR getpaseo/plugins#4306.

Rollback: previous plugin refs retain readable settings shape; older schema version behavior depends on host settings loader, so no downgrade-write guarantee. No storage cleanup. Risk: many open sections require outer scrolling; existing shared scroller retains all headings. Budget: bounded one-slice change, no visual redesign. No native-device or arbitrary third-party geometry claim. No independent review for this slice; added assertions passed initially, not red-first.
