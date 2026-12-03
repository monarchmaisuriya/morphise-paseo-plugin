# Workspace-first sidebar and bottom accordions

- Status: approved under explicit no-pause build/delivery authorization; full because layout and component ownership cross plugin boundaries.
- Date: 2026-12-03 19:32
- Repo: morphise. Botwise and Paseo read-only.
- Session mode: minimal.

## Context and problem

The workspace list must occupy the main sidebar area. Secondary content belongs in compact collapsible sections at the bottom, like Outline/Timeline in the supplied reference. Status indicators must retain color in muted rows. Existing navigation, subscriptions, menus and native Botwise behavior must survive.

## Goals / Non-goals

Move Quick Chats, reminders and sidebar steps below workspace content; style external section blocks such as Botwise after the Morphise workspace root on web. Preserve ordinary app-rail shortcuts/footer. Do not rebuild external plugin components or import private host APIs. No server/data mutation, dependencies or Botwise edits. Success: browser bottom ordering, independent fold, bounded workspace area, lifecycle cleanup and state-color tests pass before release. Guardrail: no duplicate external section or new transcript subscriptions. Check date: 2026-12-03.

## What is true today

- Quick Chats precedes the toolbar, reminders are inside the workspace scroller, steps can appear above/below it. [verified: client/sidebar-view.tsx:2215-2259,2296]
- Botwise lifts its existing body into the plugin sidebar view, but moves it only when its parent changes, not on same-parent reorder. [verified: ../botwise/client/rail-lift.ts:60-65,86-95]
- External sidebar items are outside the public sidebar-view React ownership. [verified: ../paseo/public-docs/plugins/sidebar-views.md:3,56-59]
- Shared RowShell applies opacity/grayscale to the entire pressable, including status. [verified: client/sidebar-view.tsx:315-320]

## Options considered

| Aspect | Layout order for existing external body | Move/rebuild external body |
| --- | --- | --- |
| Fit | Same live component, same parent, CSS order | New component or DOM reparenting ownership |
| Cost | Scoped web layout stylesheet | Cross-repo release and lifecycle coupling |
| Failure | External unmarked blocks require explicit placement contract | React unmount/context/placement observer conflicts |
| Evidence | Botwise same-parent placement source above | Public view ownership above |
| Completeness | 9/10 for known and explicitly marked blocks | 6/10 without larger SDK contract |

RECOMMENDATION: preserve external bodies and order their existing host siblings, with an explicit marker for future section blocks.

## Decision

- [decided] Morphise root is workspace-first flex column; bottom content uses bounded collapsible panels. Quick Chats retains its own heading/controls and settings, begins folded in the new bottom layout.
- [decided] Reminders and steps get shared accordion shell, initially folded, with separate per-mounted-view fold state. No storage migration.
- [decided] Scoped web CSS applies only to a host sidebar view containing Morphise's explicit root marker. Botwise body and explicitly marked external section blocks get bottom order, bounded overflow, square section separator and existing fold controls. Same-parent sibling reorder aligns keyboard and visual order, with original next sibling recorded and restored on cleanup. No reparent, clone or synthetic click.
- [decided] Future Morphise sections use the shared accordion. External providers must contribute a section-style block with their own accessible fold; arbitrary rail shortcut buttons are not converted into sections.
- [decided] Separate muting contexts for content and semantic state. Remove opacity/grayscale from row ancestor; apply to local text/provider/meta wrappers. Status indicators and New unread tags keep full color/opacity; unread uses accent directly even when selected. No inverse-opacity or grayscale compensation.

## Cost and scope

Estimate/time budget: 2-3 hours (assumption); stop for checkpoint if exceeded with unresolved ownership issues. Defer optional polish first, never keyboard/status/lifecycle correctness. Users: people navigating workspace chats while retaining secondary tool access. Workspace scroller retains at least 100px in 400px integrated fixture. Guardrails: zero duplicate external bodies and zero added external transcript subscriptions. Blast radius: sidebar flex layout, Quick Chat defaults on mount, reminders/steps presentation, row content wrappers, scoped web CSS. Reversible by previous plugin pin. No edits to unrelated plans/screenshots.

## Design

```text
sidebar (Morphise selected)
  -> toolbar + workspace list (flexing, minimum readable area)
  -> bottom sections (changed)
       -> Quick Chats (fold, own bounded scroller)
       -> Reminders / Steps (fold, bounded content)
       -> external Bots / marked section blocks (web layout order only)
  -> existing host footer
```

Safe defaults: initially folded secondary accordions, no changed stored options. Contract: additive data-testid markers/CSS placement, no wire contract. Quality: 280/390/700px widths; 400/900px height; workspace remains scrollable; expanded stack capped at 45% of Morphise root with overflow, external body max30% host view. Reliability: keep external component and fold state live, no DOM reparenting; cleanup removes scoped style. Threat model: existing plugin display data only, no interpretation as instructions, no new RPC/action. Containers: app owns React/plugin context, Morphise owns content layout, Botwise owns its live body. Observability: accessible headings/expanded state and explicit test IDs, no telemetry. Accessibility: keyboard-activatable headings and visible section separators, native touch targets unchanged. Experiments: local synthetic browser only. Missing: native-device runtime and arbitrary third-party unmarked section adoption not claimed. Edge cases: empty panels, all folded/all expanded, external body absent/replaced, plugin switch/unload, long titles, selected/unselected/hover/focus states. Margin: cap secondary content; do not add hidden active frame or timeline readers. Extend via accordion component or explicit external section marker only.

Design references: orchestrator design.md, design/ADAPTATIONS.md, impeccable/WORKFLOW.md, reference/polish.md, craft-floor.md. Launcher omitted under adaptations; preserve current visual system.

## Risks and mitigations

| Risk | Mitigation / check |
| --- | --- |
| External default sidebar changes | Scope to host containing Morphise root; switch-away browser test |
| Unbounded accordion height | Stack maximum and inner scrolling; short-height check |
| Status loses color/opacity | No dimmed ancestor; computed ancestor/filter tests |
| External section duplicate/remount | Order only, no clone/reparent; live external update/cleanup fixture |

## Acceptance criteria

- Given Morphise sidebar, workspace toolbar/list precedes Quick Chats and secondary sections; folded headings sit at the bottom.
- Given Quick Chats/Bots folded, each expands independently without new duplicate body; buttons still work.
- Given Morphise absent, external Bots layout is unchanged by Morphise stylesheet.
- Given another explicitly marked section sibling, it receives the same bottom ordering/bounds; ordinary rail shortcuts unchanged.
- Given muted rows, text/provider/meta follow opacity/grayscale; status has no dimmed/filter ancestor and keeps state color in selected, inactive, hovered and focused states.
- New unread tag keeps accent color and full opacity in both workspace layouts and chat rows. Keyboard order follows visual workspace-first order; target WCAG2.2AA, not independently audited for all criteria.
- Given empty reminders/steps, no empty section filler is added.

## Rollout and rollback

Feature branch, focused and full Morphise checks, independent scoped review. Abort on workspace navigation loss, duplicate external bodies or state-color loss. Exact release/local update/registry pin under authorization. Previous plugin pin restores layout; no stored data removed. No Botwise release needed.

## Parts

| Path | Action | Reason |
| --- | --- | --- |
| client/sidebar-accordion.tsx | create | Shared bottom accordion and layout CSS lifecycle |
| client/sidebar-view.tsx | change | Workspace-first layout and unmuted status ownership |
| client/quick-chat-sidebar.tsx | change | Bottom accordion default and help |
| client/sidebar-information.browser.test.ts | change | Integrated placement, fold, status ancestry |
| client/sidebar-botwise.browser.test.ts | change | External ordering/scoping lifecycle |
| client/steps-card.tsx | change | Aggregate visible-plan signal without unmounting folded feeds |
| README.md, CHANGELOG.md, package files | change | Behavior and release |

- [x] Layout/accordion implementation and integrated placement/fold/bounds tests pass. External insertion ordering observed red and fixed; other added assertions passed first.
- [x] Content-only dimming, state-ancestor and New accent tests pass; nested diff effective opacity regression proves single application.
- [x] External scope/lifecycle tests and scoped independent review complete; shared-stack overflow and nested-text double opacity findings fixed with regressions. Applied, not independently rechecked. Final full run follows.
- [ ] Authorized commit/merge/release/local update/registry PR.

## Independent check

Independent check complete: one blocking unread-tag finding and two must-verify Steps/focus-order findings fixed. New uses accent directly and is excluded from content context; status has no dimmed ancestor. StepsCards reports aggregate visibility while folded content stays mounted. Same-parent reorder plus restoration aligns focus order; browser proves workspace then Bots and one live body after updates/cleanup. Numeric workspace and scope budget clarified. Applied, not independently rechecked. Physical native-device and exhaustive Steps lifetime transition coverage remain unperformed, not claimed.

## Changes made

Initial integrated test failed on expected ancestor muting; adapted content tests now pass. External ordering test exposed append-order inversion; corrected to stable insertion after workspace frame, then passed. Browser status ancestry/New accent checks pass. Full regression/release pending. Some new assertions passed first, no universal red-before-green claim.

## Open questions

None under best-judgment authorization. Desktop/web external block support only; native external Botwise remains unchanged.
