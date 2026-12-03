# Remember visited Details reading state

- Date: 2026-12-03 21:25
- Status: implementation verified, delivery in progress; full, because this changes user-facing navigation state.
- Repo: morphise. Files: client/block-history.ts and its test, client/details-panel.tsx and its browser test, README.md, CHANGELOG.md, release metadata, broader capability tracker.
- Subagents: independent plan check only.

## Context and problem

People inspecting multiple tool outputs should return to their reading position instead of starting over. Existing Details history remembers content but mounted controls share one Wrap/Markdown/follow state. No durable storage or host mutation is needed. [verified: client/details-panel.tsx:31-59,94-108]

## Goals / Non-goals

Remember each visited block's vertical raw/Markdown reading offsets and Wrap/Markdown choice across Previous/Next and panel remount in the same plugin client. Follow tail must pause when changing blocks so a prior block cannot force another to the bottom. Success: deterministic browser fixture returns to saved offsets within 2px. Guardrail: no additional file RPC on presentation toggles and at most existing 50 entries per workspace / 20 workspace histories. Check on 2026-12-03.

Non-goals: DOM/native text-selection restoration, arbitrary unloaded timeline navigation, live checklist identity, automatic titles, renderer replacement, persistent storage and native-device parity claims. Continue these as separate roadmap gaps, not partial side work.

## What is true today

- History deduplicates by supplied key, limits to 50 items, and exposes open/move/clear. Details creates one per workspace, scoped to a plugin client, at most 20 histories. [verified: client/block-history.ts:3-19; client/details-panel.tsx:30-41]
- Existing identity includes title, path, kind and complete body. Changed body is a distinct history item. Keep that definition; no stable live-block ID exists in the supplied Details contract. [verified: client/details-panel.tsx:19-27,36]
- Explicit open tags client owner and resolves workspace before opening the panel. Foreign selections are ignored. [verified: client/sections.tsx:124-140; client/details-panel.tsx:49-51]
- Scroll callbacks/position methods exist in React Native 0.81.5. [verified: node_modules/react-native/Libraries/Components/ScrollView/ScrollView.d.ts:675-690,838-855; https://reactnative.dev/docs/0.81/scrollview]
- Async file results are fenced on effect cleanup and matching path. Selection changes must not reuse a prior block's restoration callback. [verified: client/details-panel.tsx:60-82]

## Options considered

| Aspect | State attached to bounded history (recommended) | Keep every visited block mounted |
| --- | --- | --- |
| How | Entry-local state lifecycle managed with history | Hide previous content trees |
| Fit | Existing history owns retention/eviction | Duplicates file/render ownership |
| Gives up | Browser text selection, pixel equivalence after reflow | Memory and bounded active rendering |
| Cost / risk | Small change; scroll timing needs browser test | Larger lifecycle/performance risk |
| Failure condition | Stale callback writes to wrong entry | Many retained scroll/render trees |
| Evidence | block-history.ts; details-panel.ts | Details renders up to 5,000 lines, details-panel.tsx:17,85 |
| Completeness | 9/10 for scoped state | 6/10 |

RECOMMENDATION: attach presentation state to bounded history because eviction and client/workspace isolation already belong there.

## Decision

- [decided] Extend existing history with entry-local optional presentation-state accessors, pruning state alongside entries and clear. Keep entries/index contract compatible for existing callers.
- [decided] Keep scroll offsets in mutable entry-local memory without publishing on every scroll. Controls publish through local component state; initialize by selected entry and save immediately on change. No transcript/body copies added to the state map.
- [decided] Restore through content layout/size callbacks with nonanimated scroll, including after delayed file load. Raw and rendered modes keep separate vertical offsets. Never keep active following across block changes/remount. Clamp invalid offsets to zero at the state boundary.
- [decided] Keep navigation and presentation controls mounted outside a keyed reading subtree. Key only the reading subtree by selected block and raw/Markdown mode; expansion continues presenting the same mounted subtree. Previous/Next retain keyboard focus.
- [decided] A keyed reader captures an immutable initial restoration target separately from observed offsets. Restoration waits for actual content and viewport measurements (and file-read completion), ignores clamped/intermediate scroll events until the requested offset is observed, then permanently relinquishes ownership. User scrolling intent cancels pending restoration. Later size/layout callbacks cannot reapply the original target after completion/cancellation. Old reader callbacks affect only their own entry/mode, never the current entry.

## Cost and scope

Budget assumption: 1-2 hours. Scope is history state, Details and tests/docs only, no Paseo/Botwise changes. Main risk: callback timing or content reflow overwrites the saved offset. Abort release on wrong-block state or extra RPC. Cut selection restoration and additional UI first; neither is included. Undo through previous plugin ref; all new state is memory-only.

## Design

```text
Open / Previous / Next
    -> bounded workspace history + reading state (changed)
    -> one selected Details content tree (changed)
    -> content-size callback restores saved mode offset (new)
```

1. Safe defaults: wrap true, rendered false, offsets zero; empty selection displays existing instruction.
2. Contracts: compatible internal history extension; no schema/RPC changes or migration.
3. Quality: restore within 2px at stable fixture width; presentation toggles perform zero file reads.
4. Reliability: session-only state can be lost on plugin restart or existing eviction; no durability claim.
5. Threat model: no new trust boundary/network; validate finite nonnegative scroll values, keep owner/workspace scoping.
6. Views: one plugin client, one bounded workspace history and one selected content subtree; diagram above.
7. Observability: current scroll position and existing button labels are the signal; no logs containing content. Wrong-block state fails regression and blocks release.
8. Accessibility/privacy: retain labelled keyboard controls and existing focus behavior; WCAG 2.2 AA target, no full audit claim. Only offsets/booleans in memory. Design sources: orchestrator design.md, design/ADAPTATIONS.md and impeccable WORKFLOW.md; preserve incumbent interface, no visual redesign.
9. Experiments: deterministic local browser fixture only, no production experiment.
10. Missing prerequisites: none for browser/source implementation; native-device verification remains unavailable and unclaimed.
11. Edges: empty/evicted/duplicate entries; clear; nonfinite offsets; remount; workspace/client isolation; raw/Markdown toggle; delayed file read; expansion; follow-tail disabled on navigation. No retry/timeout changes.
12. Leverage: exercise output, diff, Markdown, lazy file, remount and expanded presentation through existing Details owner.
13. Margins: existing 50 entries / 20 workspaces retained; state map must not outlive corresponding entries.
14. Growth: stable live-block identity/selection restoration requires a later explicit contract, not guessed identifiers.

## Risks and mitigations

| Risk | Likelihood / impact | Mitigation / detection |
| --- | --- | --- |
| Delayed content clamps restored offset | Medium / loses place | Restore when content size changes; delayed-read browser case |
| State leaks to another block/workspace | Medium / confusing navigation | Entry key + workspace/client owner; navigation/remount test |
| Hidden retained trees or leaking map | Low / memory growth | Single selected subtree; eviction/clear unit assertions |

## Acceptance criteria

- Given two long blocks, when navigating back/forward, each restores its saved vertical position and Wrap/Markdown choice.
- Given raw and Markdown modes, switching modes restores their independent offsets.
- Given panel unmount/remount, the selected entry restores state; plugin restart has no persistence promise.
- Given delayed file content, offset restoration waits for measurable content and performs no extra read for mode/expansion changes.
- Given Follow tail on one block, navigating elsewhere leaves follow off.
- Given eviction/clear/nonfinite input, no stale retained state or invalid scroll target remains.
- Given keyboard Previous/Next and expanded-view exit, focus remains on the navigation control or returns to the expansion control without losing reading position.

## Rollout and rollback

Run focused unit/browser tests red then green, existing Details tests, typecheck and full Morphise suite. The focused browser command must supply MORPHISE_UI_RUNTIME and PLAYWRIGHT_MODULE and report executed tests with zero skips; missing prerequisites block delivery. Expand the fixture with actual long content and content-kind switching. Use delayed file completion followed by user scroll and further layout change to prove restoration relinquishes ownership. Release only if all scoped checks pass. Existing native/default renderer stays unchanged. Previous release restores old navigation behavior; new state needs no cleanup or migration.

## Parts

| File | Operation | Reason |
| --- | --- | --- |
| client/block-history.ts; client/block-history.test.ts | change | Bounded entry-state retention |
| client/details-panel.tsx; client/details-panel.browser.test.ts | change | Bind presentation to selected entry |
| README.md; CHANGELOG.md; package.json; package-lock.json | change | Behavior/limits and release metadata |
| docs/2026-12-03-1110_morphise-capability-expansion_plan.md | change | Reconcile delivered subset without closing selection/native gates |

### Bounded history state
- [x] Write eviction/reopen/clear state tests, observe missing state-method failure, implement compatible state storage; finite nonnegative offset validation lives at the reader boundary.

### Details integration
- [x] Long-block/mode/remount/follow/file tests execute with zero skips. Initial missing test marker was harness failure, not behavioral red. Subsequent shared-Wrap failure established cross-block state defect. One timing failure exposed delayed scroll-event loss; final web offset is captured in layout cleanup before unmount. Ten consecutive browser runs pass after correction.

### Delivery
- [x] Full regression/typecheck/whitespace; update tracker/docs. Full browser-enabled suite: 1,694 passed, 11 skipped. Focused history and Details browser: 3 passed, zero skipped; Quick Chat/sidebar combined checks: 6 passed.
- [ ] Release/local exact pin/validated registry submission under standing delivery authorization.

## Independent check

Independent: present as is, 2 must-verify fixes and 1 note applied, not re-checked. Current-state/architecture/scope/decision/quality/cost criteria pass. Failure/recovery: added pending-target lifecycle and user-cancellation contract. Verification: explicit browser execution/zero-skips release gate and expanded long-content/mode fixture. Completeness: toolbar remains outside keyed reader; keyboard focus and expanded-view exit tests required. No blocking finding or contested finding remains.

## Changes made

Implemented bounded history-local reading state and single keyed reader with separate raw/rendered positions. Toolbar remains mounted; navigation/expanded-exit focus checks pass. Held file read restores position after resolution; later wheel/resize does not reset it or add file reads. No text-selection/native-device restoration claim. Quick Chats request incorporated: remove Show more/Show less, expose all matching chats in fixed viewport, preserve count as visible-height preference and existing activity filters/preview subscription bound. Browser tests and current docs updated. No independent code review performed for this slice; plan review corrections applied and runtime-tested, not independently rechecked.

## Open questions

None for this bounded slice. Text selection, arbitrary timeline navigation and native runtime evidence remain explicitly separate gates.
