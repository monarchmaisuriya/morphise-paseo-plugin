# Customisable bottom status bar

- Date: 2026-11-30 04:20 (clock read during this task).
- Status: planned, API feasibility gate remains before implementation. M requested adding a highly customisable bottom status bar to the plan, matching the supplied reference.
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

1. Feasibility: verified insertion/inset point, active-workspace and terminal/update APIs; record unsupported metrics. Limit 45 minutes, then checkpoint if unresolved.
2. Device settings/data adapters: pure formatting/count tests, bounds, stale/partial handling. No invented metrics.
3. Bar/fallback/settings UI: lifecycle ownership, ordering/groups, responsive overflow, focus and themes.
4. Isolated render, full suite, release/rollback. Budget three hours after feasibility; no silent scope cuts.

Rollback: disable the new opt-in setting or install the previous release. No existing settings/data deletion. Release gate: one overlay, leaked timer/subscription, wrong-host value or fabricated zero blocks shipment.

## Current outcome

This file is the requested plan, not a claim that the global bar is already implemented. Tasks list refinement proceeds independently. Memory, CLI update counts and the global insertion API remain unverified prerequisites and are not advertised as working features.
