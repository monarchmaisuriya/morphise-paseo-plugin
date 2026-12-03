# Five-row bottom-section viewports

Status: done.

## Scope and decision

Show five standard chat rows before scrolling when height permits, across Quick Chats, Bots and shared secondary sections. Preserve fold state, ordering, shortcuts, semantic colors and 8px bottom margin. Short windows remain bounded and leave workspace scrolling. No Paseo source edits.

Existing limits were Quick Chats default 3 rows / 35% sidebar cap, shared bodies 180px, Bots measured default 3 rows / 40% window cap and shared stack 45%. [verified: shared/quick-chat-sidebar.ts; client/sidebar-accordion.tsx; client/sidebar-view.tsx; ../botwise/shared/bots.ts; ../botwise/client/bot-chats.tsx read before changes]

Decision: Quick Chats and Bots are fixed at five rows (Quick Chats capped at 50% of the sidebar, Bots at 50% of the window). Shared accordion bodies allow 260px, the shared bottom stack and unslotted external sections 60%, registered external sections 300px (36px desktop header + 4px + 260px). The row-count settings are removed rather than migrated. Reason: one fixed viewport replaces a setting whose old default could not be told apart from a deliberate 3. Cost: any saved custom count (for example 1 or 10) is no longer honoured. The stored count stays valid in the settings schema so older clients still parse it; no data is deleted. External sections are bounded, but provider row heights are not guaranteed to equal 52px, and a compact 44px header leaves registered sections 8px short of five standard rows.

## Acceptance and evidence

- [x] Quick Chat scroller measures 260px for five 52px rows on tall fixture; age filtering/all-chat scrolling and short viewport/workspace minimum checks pass (4 focused tests).
- [x] Bots viewport equals sum of five actual measured row heights plus gaps; short-window and lifecycle regressions pass (21 focused tests).
- [x] Settings tests prove saving the form keeps the stored count and other settings unchanged; the count no longer affects height. Both typechecks and whitespace pass.
- [x] Unslotted Bots (Botwise fallback position) fits its header and five rows on a tall sidebar; registered external sections are capped at 300px (`client/sidebar-botwise.browser.test.ts`).
- [x] Full suites, final typechecks/whitespace, exact-ref local updates and validated registry submission.

## Changes made

- v0.116.0: five-row viewports released; Botwise browser-enabled suite 217 passed.
- v0.116.2: Morphise's 50vh `!important` rules on `botwise-chat-scroll` removed; a browser test proves Botwise's own limit applies in the fallback position and the bottom slot.
- v0.116.1: unslotted external sections and Bots fallback raised from 30% to 60% so five rows fit; Details reading position no longer lost to a late scroll event (see `docs/2026-12-03-2242_details-late-scroll-reset_rca.md`).
- Botwise v2.10.10 (c2d2fa2) is released, merged to main, running locally and pinned by registry PR getpaseo/plugins#4306.

Rollback: previous plugin refs retain readable settings shape; older schema version behavior depends on host settings loader, so no downgrade-write guarantee. No storage cleanup. Risk: many open sections require outer scrolling; existing shared scroller retains all headings. Budget: bounded one-slice change, no visual redesign. No native-device or arbitrary third-party geometry claim. A fresh-reader review ran after v0.116.0; its findings were fixed in v0.116.1 and in v0.116.2 Morphise stopped overriding the Bots chat list height, so Botwise alone sets it (50% of the window in 2.10.10, 40% in earlier versions). The Quick Chats 260px assertion fails on the parent commit; the loosened short-window limits only follow the new caps and do not prove five rows.
