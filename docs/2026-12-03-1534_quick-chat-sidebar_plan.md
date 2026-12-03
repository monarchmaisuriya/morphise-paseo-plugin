# Quick Chats sidebar section

- Date: 2026-12-03 15:34
- Status: approved under standing no-pause implementation authorization; full because this changes visible navigation and persisted device preferences.
- Repo: morphise. Paseo checkout read-only.
- Files: proposed new shared/quick-chat-sidebar.ts and client/quick-chat-sidebar.tsx; existing client/sidebar-view.tsx, client/quick-chat-preferences.tsx, shared/quick-chat.test.ts, client/quick-chat.browser.test.ts, client/sidebar-information.browser.test.ts, README.md, CHANGELOG.md; adjacent tests as needed.
- Subagents: independent plan check only.

## Context and problem

People need direct access to their project-free conversations beside project navigation, without opening the full Quick Chat screen or making the sidebar taller when revealing more chats. Preserve the existing shortcut, native conversations, status marks, theme and other sidebar content.

## Goals / Non-goals

- Separate Quick Chats section above Morphise sidebar filters, similar to the supplied Bots reference.
- Device controls: show section, collapsed count (default 3, valid 1-20), sort (recent activity default, oldest activity, title), last-active window (all time default, 24h, 48h, 7d, 30d).
- Show more reveals only matching chats; it never bypasses age filtering and never enlarges the list viewport. Show less restores the count. A short viewport reduces the same height in both modes.
- Success metric: all specified navigation, filter and fixed-height browser scenarios pass before delivery on 2026-12-03. Guardrail: zero new transcript reads, prompts, creation/archive calls or server RPCs from this section.
- Non-goals: changing Bots, native sidebar replacement, chat deletion/archival, transcript previews, rewriting existing quick-chat preferences, global project filtering, paused Details restoration, unrelated roadmap work.

## What is true today

- The shortcut uses live host-scoped agent refs and counts only non-idle owned chats; it opens the full screen. [verified: client/quick-chat.tsx:256-258]
- Device Quick Chat settings already have revision-safe saves and visible errors. [verified: client/quick-chat-preferences.tsx:23-33]
- Morphise owns its replacement sidebar and inserts content before the filter header. Its clock already advances every minute. [verified: client/sidebar-view.tsx:1884-1888,2177-2184]
- Agent snapshots have metadata, parent identity, title/provider and lastActivityAt. Ref queries accept filters/comparators and native navigation accepts full host-qualified refs. [verified: node_modules/@getpaseo/plugin/dist/contracts.d.ts:61-89; node_modules/@getpaseo/plugin/dist/client/query.js:26-44; /Users/monarchmaisuriya/Experiment/paseo/public-docs/plugins/sidebar-views.md:61-95]
- The host omits archived agents before snapshot projection. [verified: /Users/monarchmaisuriya/Experiment/paseo/packages/app/src/plugins/client-state/source.ts:105]
- New section requires exact true metadata marker and null parent. Public snapshots lack the internal flag, so the section cannot independently enforce that hidden-agent property; ordinary unmarked helpers and children are excluded. Archive exclusion comes from the host projection. Default daemon update filtering excludes internal agents, but unusual cache/timeline admission is not claimed exhaustively covered. [verified: shared/quick-chat.ts:5-8,56-59; node_modules/@getpaseo/plugin/dist/contracts.d.ts:61-89; /Users/monarchmaisuriya/Experiment/paseo/packages/server/src/server/session/agent-updates/agent-updates-service.ts:142-148; /Users/monarchmaisuriya/Experiment/paseo/packages/app/src/runtime/directory-sync/agent-replica.ts:66-96]
- Assumptions: no native-device runtime evidence yet. This slice will prove browser behavior and type compatibility, not physical-device scrolling.

```text
host agent snapshots (existing)
  -> owned top-level Quick Chat filter (new)
  -> age filter + deterministic sort (new)
  -> bounded sidebar list (new)
  -> host-qualified native navigation (existing)
```

## Options considered

| Aspect | Section in Morphise sidebar | Expand existing header shortcut |
| --- | --- | --- |
| How | Insert list above sidebar filters | Put list below navigation shortcut |
| Fit | Already owns main sidebar column | Header supports multirow items |
| Tradeoff | Requires Morphise sidebar selected | Rail reduces multirow blocks to an icon |
| Cost/risk | Small component and settings; local layout risk | Rail/layout relocation needed for screenshot parity |
| Failure | Not visible in default host sidebar | List disappears in rail mode shown in reference |
| Evidence | client/sidebar-view.tsx:2177-2184 | client/polish/web/sidebar-rail.ts:198-208 |
| Completeness | 9/10 within Morphise sidebar | 6/10 without broader layout changes |

RECOMMENDATION: section in Morphise sidebar because the supplied rail layout retains the main content column and hides header-block lists.

## Decision

- [decided] Extend Morphise's sidebar content, retain shortcut; do not move or duplicate native tabs or alter Bots.
- [decided] Separate device settings document, proposed id quick-chat-sidebar, prevents older Quick Chat preference writers from stripping new fields.
- [decided] Default section visible, 3 rows, recent first, all-time. Time filter hides older/unknown/future timestamps strictly; all-time retains unknown dates sorted last. Use lastActivityAt only, not metadata-update time.
- [decided] Every connected host's matching refs may appear, like the existing cross-host sidebar; rows include host label when multiple hosts exist. Navigation always uses the row ref. No local-host substitution.
- [decided] Keep existing general sidebar lists unchanged. The Quick Chats section is an additional shortcut surface, not a data migration.

## Cost and scope

Estimated 1-2 hours (assumption, no comparable estimate measured). One cohesive UI/settings slice plus tests. Main risk is nested layout stealing workspace height; cap section to 35% of the available sidebar, with count-derived preferred height and at least 44-point rows. Cut optional visual refinements first, not requested controls or ownership checks. Reversible through visibility switch or previous source pin. No dependencies or host edits.

## Design

1. Safe defaults: new device document validates enabled boolean, count integer 1-20, explicit sort enum and age enum. No zero/unlimited sentinel. Separate all-time enum value.
2. Compatible contracts: new document only; old versions ignore it, original preferences unaffected. Settings save merges current values and uses revision; conflicts/errors remain visible, no automatic retry.
3. Quality: 280/390/700px browser widths, light/dark and 400/900px heights. Measure outer sidebar View onLayout; pass its height to the section. Whole-section maximum is 35% of that measurement, list preferred count*64 plus fixed 44-point heading and 44-point footer; deduct those controls from the list viewport. Both the outer sidebar and workspace flex wrapper use minHeight:0. Show more changes section height by at most 1px at the same viewport; last matching row reachable by inner scroll, no page-wide horizontal overflow. Mandatory real-sidebar short-height fixture must retain at least 100px workspace scroller with default toolbar and section count20; also test top steps/filter content and report if that pre-existing content alone exhausts the available space.
4. Reliability: no server operations; invalid/loading preferences disable writes and show state. Existing chats remain reachable via shortcut when section disabled. No durability claim beyond host settings contract.
5. Threat model: metadata is untrusted display data; exact marker/parent validation, React text rendering, no payload actions. Same-id two-host navigation test; ordinary helpers/unmarked chats excluded. Internal visibility follows host filtering because public snapshots omit that field; do not claim synthetic internal-flag tests prove real projection behavior. No transcripts collected.
6. Views: device settings -> section filter/layout -> native navigation. The app owns snapshot lifetime and host routing; Morphise owns only presentation and new device settings. No new daemon container.
7. Observability: visible count, window label, empty/hidden-by-window state, saved/error feedback; no telemetry. Any wrong-host open or extra mutation aborts delivery.
8. Accessibility: WCAG 2.2 AA target; named heading/collapse/show-more buttons, expanded states, labelled scroll region, 44-point touch rows, visible focus through existing primitives. English-only controls; original chat text unchanged. Sources: orchestrator design/ADAPTATIONS.md, impeccable/WORKFLOW.md, reference/harden.md and craft-floor.md. Source launcher and localization expansion omitted under adaptations and confirmed English-only scope.
9. Experiments: no A/B or live provider requests; synthetic browser fixtures only.
10. Missing: physical native runtime/device verification unavailable, report unverified; not required to claim browser delivery. Public API available in pinned SDK 0.18.2. No private import.
11. Edges: empty refs, missing metadata/title, child/helper, archived/internal flags, invalid/future/unknown dates, cutoff equality, tied dates, 20/max and invalid counts, duplicate same-id across hosts, settings hydration/conflict, live removal/rename, filter expires during minute tick, collapse/remount and short window.
12. Scenarios: zero chats; 2 chats; 8 chats with limit3; 24h cutoff; same-id remote chat; 400px window; settings conflict; disabled section. All retain existing shortcut and native opening.
13. Margins: 64-point rows (44-point minimum touch target), preferred list height count*64, maximum total section height 35% of measured sidebar height. Header/footer stay outside inner scrolling; list gets the remaining height. Hide section when no eligible chats; show filtered-empty state when all eligible chats are excluded by age. Actual text is single-line title plus status/provider/time; no transcript preview. Lists beyond 20 still use expanded scroll, not an unbounded viewport.
14. Growth: reuse SDK queries, status mark and theme kit. Virtualization only if measured large-list cost requires it; no generalized sidebar section framework.

## Risks and mitigations

| Risk | Likelihood / impact | Mitigation / signal |
| --- | --- | --- |
| Sidebar squeezes project list | Medium / navigation cost | Responsive 35% maximum; short-height browser checks |
| Date interpreted as update not activity | Medium / misleading filter | LastActivityAt only; invalid/future boundary tests |
| Cross-host ID collision | Low / wrong destination | Ref key and full native ref; two-host browser assertion |
| Older writer erases new preferences | Medium / lost settings | Separate device document; existing prefs unchanged |
| Native scroll differs | Unknown / usability | Public ScrollView only; no native-verification claim |

## Acceptance criteria

- Given 8 eligible chats and defaults, show 3 newest with hidden count 5.
- Given Show more, all matching chats become scrollable with the same viewport height; Show less restores 3.
- Given count 1 or 20, respect the count; reject 0, negatives, fractions and >20 without saving.
- Given each age window, hide older/invalid/future activity and include exact cutoff; Show more does not reveal excluded chats. All time restores them, unknown last.
- Given sort changes, use deterministic activity/title order with host-qualified tie break.
- Given unmarked/helper/child/archived chats, exclude them; given two hosts sharing an ID, open the chosen host's chat.
- Given preference save conflict/failure, report it and retain confirmed state; do not erase existing startup/appearance settings.
- Given narrow/short viewport, no horizontal page overflow and workspace list remains usable.
- Given section disabled/collapsed, existing Quick Chat shortcut still opens full screen.

## Rollout and rollback

Implement locally on a feature branch, no Paseo changes. Before release: focused tests, Morphise typecheck, authorized Morphise regression, review and browser render. Never run Paseo's full suite. Abort on wrong-host navigation, unintended chat mutation or growing Show more height. Roll back with visibility off or previous exact plugin source pin; do not remove settings or chats. Release/registry submission remains covered by standing delivery authorization.

## Parts

| Path | Action | Why |
| --- | --- | --- |
| shared/quick-chat-sidebar.ts | create | Device schema and pure matching/sort policy |
| client/quick-chat-sidebar.tsx | create | Bounded list and settings section |
| client/sidebar-view.tsx | change | Insert section above filters |
| client/quick-chat-preferences.tsx | change | Add sidebar controls without altering prior preferences |
| shared/quick-chat.test.ts | change | Policy boundary tests |
| client/quick-chat.browser.test.ts | change | New settings and rendered section tests |
| client/sidebar-information.browser.test.ts | change | Mandatory actual sidebar placement and short-height regression |
| shared/settings-directory.ts, shared/settings-directory.test.ts | change | Make sidebar count/recency controls discoverable from settings search |
| README.md, CHANGELOG.md | change | Feature scope, defaults and platform limits |

### Policy and preferences

- [x] Test exact ownership, dates, sorting, limits and defaults; eligible cutoff test observed red before policy implementation. Sorting/default assertions passed on first execution after implementation, no separate mutation probe yet.
- [x] Implement independent settings schema and pure predicate/comparator; no existing preference schema change.

### Presentation and integration

- [x] Build responsive section using live refs, status marks and native navigation; rendered test observed missing row before implementation, then passes default limit, fixed-height expansion, age hiding and same-id routing.
- [x] Integrate settings controls with revision/error behavior, heading visibility and short-viewport layout; existing Quick Chat screen behavior passes. Added PopoverHost at settings surface owner after regression exposed missing dropdown context. Mandatory actual sidebar test proves last-row inner scrolling, fixed toolbar position and at least 100px workspace viewport at 400px height with default controls. Exhaustive top-step/filter-tag combinations not measured.

### Verification and delivery

- [x] Typecheck, targeted and Morphise regression pass after short-height correction: browser-enabled regression 1,681 passed, 11 skipped; typecheck and whitespace clean. Policy cutoff and rendered missing-row tests observed red; additional assertions passed first without separate mutation probes.
- [ ] Update docs, release under standing authorization, exact local update and validated registry pin; do not claim unrelated roadmap complete.

## Independent check

Independent: present as is; 0 blocking, 0 must-verify open, 2 applied not re-checked. Criteria 1,3-7,10-13 pass; 2,8,9 corrected. Height finding fixed by whole-section measured allocation and mandatory integrated test. Internal-field finding fixed by exact public-data guarantee and explicit limit; default upstream exclusion source traced, cache/timeline paths not claimed exhaustive. Applied, not re-checked.

## Changes made

### Sidebar row design correction

Confirmed extension: match Bots heading/count badge/Plus and ArrowUpRight shortcuts; provider artwork and latest assistant preview replace provider/status text; use workspace RowShell, shared status/permission owner, runtime strip and hover/focus actions. Preserve all existing list settings and fixed-height expansion. Existing no-transcript-read constraint is revised for explicitly requested previews: bounded tail100 subscription only for mounted displayed rows, cleaned up on filtering/collapse/unmount, no agent wake/send. Menu offers native Open chat/Open workspace and Copy title, plus Continue in project only on installation host through the existing screen route. No direct archive mutation from this slice. New shortcut opens the existing model/start screen, never silently creates a paid helper/chat. Global opener host ownership remains the existing installation route; cross-host row navigation uses full refs. Structural owner: row renderer supplied by sidebar-view, so section owns filtering/height only and cannot drift from workspace hover geometry. Tests: integrated preview/live updates, provider SVG, same state mark, header shortcut destinations, hover/action transition, keyboard, menu survives pointer exit, no geometry movement, fixed height, prior Quick Chat suite. Browser/native verification limits remain explicit. Prior implementation visual quality was rejected; this correction supersedes its separate sparse row presentation.

Implementation check: focused browser parity and existing Quick Chat flow pass; rendered fixture captured with real provider SVG and control-icon fixture. Shared status component retains workspace color/animation settings. Independent static review was partial due to an incorrect source lookup; it found unbounded expanded-row subscriptions. Fixed at section owner with exact 64px row slots, scroll-range visibility and at most 12 nearby subscriptions; off-screen rows retain titles/actions without timeline reads, scroll/collapse/filter cleanup stays in existing preview hook. Regression verifies expansion does not fetch every timeline. Applied, not independently rechecked. Quick Chat shortcut now lends its own installation screen opener, so shortcuts do not depend solely on the Workbench item being shown. Final full regression/release pending.

Implemented policy, bounded section and independent explicit-save settings. Independent implementation review found controls could consume the whole viewport below 252px sidebar height; corrected allocator now uses compact labelled notice when controls plus 44px row cannot fit, hides section below 44px budget, retains existing shortcut. New 240px regression passes; correction applied, not independently rechecked. Typecheck/targeted tests pass. Final regression and delivery pending. No physical-device verification or exhaustive top-step/filter-tag combinations claimed.

## Open questions

None. Routine choices use the defaults and constraints above under existing best-judgment authorization.

Spacing correction: desktop header 32px (touch 44px), row slots 52px, two-line padding4/gap1; remove duplicate host text line while retaining host-qualified labels/navigation. Preview scroll-range calculations use the same rowHeight as slots. Focused browser checks/typecheck pass; screenshot inspected. No settings change. Additional spacing assertions passed first, no separate mutation probe.

State visibility RCA: agent updates can be newer than the minute display clock. Sorting treated that timestamp as future/unknown, demoting the active row below the default count; age filters could hide it too. Reproduced by changing quick-0 to running with current lastActivityAt, observed row disappearance before fix. Query predicate/comparator now evaluate against max(display clock,current wall clock) on snapshot evaluation; genuinely future data remains invalid. Same row proves running, permission, failed and idle transitions. Recurrence test: no for fresh local activity between minute ticks. Detection gap: earlier fixture deliberately used old timestamps; now includes live-time transition. Spacing and state fix ship together in 0.107.0.
