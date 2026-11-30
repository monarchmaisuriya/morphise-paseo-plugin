# Customisable bottom status bar

- Date: 2026-11-30 04:20 (clock read during this task).
- Status: implemented and verified for the executed desktop/web scenarios; prepared for v0.89.0 release. The global bar is opt-in and device-local. Native runtime and real split/terminal workspace checks remain unverified.
- User: M wants persistent, low-noise awareness of account usage and current work without opening separate screens.
- Scope: an opt-in desktop/web status bar across the application, independent of Tasks. Native/compact clients retain the supported sidebar-footer presentation. No Paseo source edits.

## Design direction

A 24/28/32 px bottom band, in the active theme, with left/centre/right item groups. It occupies reserved layout space rather than covering terminals, composer controls, resize handles or rail buttons. The app remains unchanged when off. No banners, cards or repeated labels.

Each item can be shown/hidden, reordered and assigned to a group. Options: icons/labels/both, text/icon size, gap, padding, separator style, top-border visibility, background from theme surfaces, muted/full foreground, numeric precision, refresh interval (bounded 30/60/300 seconds) and per-item click target. No arbitrary scripts, filesystem commands or raw CSS in settings.

Default starter set: provider usage on the left; running/waiting agents, workspace count and connection state on the right. Extra readings start off. Unsupported readings show “Unavailable” or are hidden by the chosen policy, never fabricated as zero. Hover/focus explains the host, source, measurement window and freshness.

## Source inventory and honest labels

| Candidate | Evidence available now | Planned behaviour / missing check |
| --- | --- | --- |
| Provider usage | `client/dispatch-quota.tsx:5-9` uses optional `providers.listUsage`; existing usage response has labelled windows | Provider artwork, used percentage and named quota window. Missing API/provider result is unavailable. No automatic auth changes. |
| Running/waiting agents | `client/chats.ts:9-17,32-42` owns streamed agent status | Count the selected host's visible top-level agents; define running/waiting rather than use a generic “Agent” dot. |
| Completed today | `shared/work-calendar.ts:5,12`; work-store hooks record completed turns, not completed tasks | Optional “Completed turns today”, with local-day bounds and partial coverage. Do not call this “tasks done” or copy “0 done today” without a task completion event source. |
| Workspaces | Existing `SurfaceDeps.workspaces`, used by task/dispatch surfaces | Count current host workspace records with explicit open/background policy. |
| Connection | Existing taskHost and stream stores | Host name and stream health; stale/offline state, not a perpetual green dot. |
| Terminals | SDK terminal queries exist in sidebar code | Must verify exact supported snapshot/filter semantics before adding count. No automatic terminal start. |
| Memory | No verified application-wide memory API found in inspected public contribution docs | Do not display plugin process RSS as Paseo/app/system memory. Defer until a supported, correctly scoped metric is verified. |
| CLI updates | Existing `polish.update.check` checks Morphise plugin updates only (`shared/polish/update.ts:12-27`) | Label “Morphise update”, manual check or bounded opt-in cadence. Do not claim “2 CLI updates” without a supported provider CLI inventory/update API. |
| Services/ports | Workspace records have service metadata (`client/workspaces.ts`) | Optional count limited to the selected workspace/host; verify active-workspace source before implementation. |

## Integration gate

Paseo public plugin reference exposes sidebar footer contributions, not a global status-bar registration (`public-docs/plugins/reference.md:730`). The existing app rail already uses an opt-in web DOM adapter, but that is not proof that a bottom bar can safely reserve full-window space.

Before code: inspect the exact deployed Paseo 0.18.1 shell layout and public SDK. Prototype only in an isolated daemon and verify normal workspace, Tasks, Settings, split panes, bottom terminal, narrow overlay and macOS traffic-light layouts. Prefer a public registration if one exists. If none exists, an explicit web-only adapter must own one layout inset and restore it on disable/reload, with supported footer fallback on native. No fallback may silently cover existing controls or mutate host source. Implementation blocked until these checks settle the insertion/inset point.

## State, safety and accessibility

- Appearance/order on device; no credentials or customer content in the record. Bounded item lists and enums, deterministic defaults. Failed saves remain visible; old clients keep their existing UI.
- Only read existing snapshots/usage endpoints. No provider start, automatic update, installation or remote mutation.
- Empty/loading/error/stale/partial readings are separate states; show a last-refreshed timestamp in details. Pause polling when disabled, offline or document hidden. Dispose timers and subscriptions on stop.
- Keyboard reachable items, descriptive labels, >=24px targets, visible accent focus, tooltips on keyboard focus as well as hover, WCAG 2.2 AA contrast target. On narrow widths collapse lower-priority items into a More menu; never squeeze below touch/keyboard target sizes.

## Acceptance and verification

- Off leaves zero DOM/style changes, timers and subscriptions.
- Reorder/toggle/group/appearance survives reload on the same device; another device retains its choices.
- Bar height is reserved once; composer/terminal/footer remain fully usable at 390/700/1440px and split layouts.
- Usage/counts derive from controlled fixtures with correct host/window labels; unavailable data never becomes zero.
- The global web adapter restores exact owned changes after navigation, disable and plugin reload.
- Browser tests run with the supplied UI runtime and Playwright environment, not skipped. Real isolated Paseo checks use synthetic data and read-only operations. Native fallback source/type check and render check if a native runtime is available; otherwise explicitly not verified.

## Parts and budget

- [x] Feasibility: public footer contribution hosts the component. Desktop/web >=900 px uses a manual Popover API top-layer element plus one stylesheet reserving root height. No React node reparenting or host ancestor-transform overrides. Compact/native/unsupported API fallback remains a footer. Real isolated app verified 1440x28 geometry, details interaction, Tasks navigation and compact/desktop restoration.
- [x] Device settings/data adapters: bounded schema, unique complete item inventory, ordering and validated usage formatting. Provider source timestamps, named quota windows and unavailable states retained. Counts use host-filtered SDK snapshots.
- [x] Bar/fallback/settings UI: item visibility/order/groups/actions; sizes, spacing, padding, separators, theme background, muted/full text, precision, refresh and unavailable policy. Settings save conflicts/errors remain visible. Narrow readings use More; disable/reset stops component effects.
- [x] Final isolated light/dark render, typecheck/full suite and implementation handoff. Full suite: 1,500 passed, 24 skipped; 198 files passed, 3 skipped. Release v0.89.0 retains the runtime limitations below.

Rollback: disable the new opt-in setting or install the previous release. No existing settings/data deletion. Release gate: one overlay, leaked timer/subscription, wrong-host value or fabricated zero blocks shipment.

## Current outcome

The implementation is in client/status-bar.tsx, with its only DOM boundary in client/web.ts. Device contract and usage adapter are in shared/status-bar.ts and shared/status-bar-usage.ts. index.client.tsx owns registration cleanup; the settings directory indexes the new page.

The source inventory lists candidates, not mandatory invented readings. Completed turns, terminal inventory, services and Morphise update checks are not enabled readings in this implementation. Memory and generic CLI-update readings are explicitly unavailable placeholders, hidden by default. Native rendering remains unverified without a runtime. The global bar depends on the footer contribution remaining visible and mounted in Paseo settings.

## Changes made and evidence

- Browser regression caught React node reparenting on unmount (`removeChild`), then real-app testing caught transformed-sidebar containing blocks and host stacking. Final adapter uses a top-layer popover without moving nodes or changing sidebar transforms. [verified: client/status-bar.browser.test.ts; isolated Paseo checks]
- Browser checks cover off/no request, host isolation, named quota windows, all three heights at 390/700/1440 px, compact fallback, composer clearance, single inset, details, disable cleanup, preference persistence, order/group changes, failed save and malformed provider report. [verified: client/status-bar.browser.test.ts]
- Unit checks cover disabled defaults, schema bounds, duplicate/missing items, ordering, source timestamps and stale/malformed usage. [verified: shared/status-bar.test.ts; shared/status-bar-usage.test.ts]
- Final full suite: 1,500 passed, 24 skipped; typecheck passed. [verified: status-bar-final-tests.log; npm run typecheck]
- Final isolated app check in Chromium 145.0.7632.6: dark theme, 1440x28 full-width band, clickable details, compact/desktop cleanup and zero page errors. Light theme inspected separately. [verified: isolated browser run; status-bar-dark.png; status-bar-top-layer.png]
- Limits: no native runtime, real split/terminal workspace, or macOS desktop traffic-light render was executed. Those acceptance scenarios remain unverified and block an unconditional release-readiness claim. No provider mutation or normal-daemon changes were made.

## Success criterion and rollback

Success: one thin bar, zero covered composer controls, zero page errors, no wrong-host values, and exact owned-style cleanup in executed fixture and isolated-app checks. Verify before release on 2026-11-30. Rollback: disable Status bar or revert to the prior release; no records are deleted. Compatible addition: a separate version-1 device settings record, no migration or existing record rewrite.
