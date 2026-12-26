# Sub-agent provider icons

- Date: 2026-12-26 20:03
- Status: done; full because this changes user-facing sidebar rows. Local implementation complete; not released or installed.
- Repos: morphise. Folders: client. Files: client/sidebar-view.tsx; client/sidebar-information.browser.test.ts.
- Subagents: one independent plan check; no parallel implementation.
- Closing steps: commit and push subagent-provider-icons; merge its pull request into main; publish v0.223.8; update the existing local morphise installation to that tag. Release and local installation approved. Registry submission is outside this task.

## Context and problem

Sub-agents need a recognizable provider icon alongside their current status. Their renderer currently chooses only StatusMark when `sub` is true. Regular chat rows already have their own source/provider layout. [verified: client/sidebar-view.tsx:553-591]

## Goals / Non-goals

Show each sub-agent's own provider artwork with its status at the lower-right corner. Preserve row labels, selection, navigation, muting, branching and status rules. Do not change regular agents, nested workspace rows, data, settings or installed software.

For sidebar users, success metric: every synthetic sub-agent has one matching provider icon. Guardrail: zero regular chat rows lose their source tile. Check on 2026-12-26 during local verification; release is outside scope.

## What is true today

AgentRow selects provider from the host agent, computes permission-aware status, and explicitly selects StatusMark for sub-agents. SubAgents supplies `sub` only for actual child agents. [verified: client/sidebar-view.tsx:553-565,583-591,648-660]

StatusSpinner owns status appearance and motion. statusDot returns no spinner for a finished, seen agent. Provider artwork belongs to the host ProviderIcon. [verified: client/status-spinner.tsx:41-54; shared/status-dot.ts:21-28; client/provider-stack.tsx:25]

Assumptions: the host hook returns a valid provider string, as the existing regular-row rendering already requires. Missing agents return no row. No new external input or boundary is introduced.

## Options considered

| Aspect | Dedicated sub-agent icon | Change regular SourceTile |
| --- | --- | --- |
| How | Compose host provider artwork and existing status mark | Add another mode to the regular source component |
| Fit | Changes only the explicit sub-agent branch | Touches shared regular-row rendering |
| Cost and risk | Small component, local caller | Wider regression surface |
| Gives up | One small presentation component | Simpler source-tile contract |
| Failure condition | Badge geometry or muting incorrect | Existing row layouts accidentally change |
| Evidence | sidebar-view.tsx:583 | source-tile.tsx:57-76 |
| Completeness | 10/10 | 10/10 |

RECOMMENDATION: dedicated sub-agent icon because regular rows must stay unchanged.

## Decision

[decided] Replace only the sub-agent StatusMark with SubAgentIcon, a private component in client/sidebar-view.tsx. Reuse ProviderIcon, providerIconColor, statusDot, StatusSpinner and statusTooltip. Keep status separate from the provider's monochrome mute treatment. This fixes the renderer that omits provider artwork rather than modifying data or applying CSS to unrelated rows. Keeping it in the sidebar file lets it reuse the private MutedMark wrapper without exporting that implementation detail.

## Cost and scope

One part: assumed best 0.25 hours, likely 0.5 hours, worst 1 hour. Total 0.25-1 hour. Budget: 1 hour; if setup exceeds it, stop and revise rather than cut verification. Browser harness setup is the largest estimate uncertainty. No dependency, configuration, schema or public API change. Reversible by restoring the old sub-agent branch and removing the new component.

## Design

SubAgentIcon uses a 24px icon slot and host provider artwork at 12px. One 8px StatusSpinner sits in an absolute lower-right wrapper with the existing 2px surface halo. A seen completion keeps the provider but has no status badge. Its tooltip and accessible label name provider and status. The row remains the only click target.

Use theme colors and existing provider accents. Match current MutedMark behavior: the icon may become monochrome, the status must retain its status color. No new motion. Native primitives only.

Code shape: AgentRow owns the sub/non-sub decision once. The new component hides provider/badge composition. Existing host data stays trusted; no new validation. Deleting the component and restoring that one branch removes the feature. Regular rows are pinned by the existing browser fixture.

Design references: orchestrator references/design.md and references/design/craft.md. Target WCAG 2.2 AA for touched content: accessible provider/status text, unchanged keyboard target and navigation, no overflow at 320px, reduced motion inherited from StatusSpinner.

Checklist:
- Safe defaults, contracts, reliability, threat model, experiments, capacity and growth are n/a: no configuration, data or service changes.
- Quality: no new requests or timers. Views: n/a, one local presentation branch.
- Observability: DOM/accessibility labels and browser assertions. Require the browser test to execute, not skip, with both runtime environment variables set.
- Accessibility checks explicitly assert provider text, reduced-motion animation, and narrow-width overflow.
- Missing dependencies: reuse existing node_modules and local browser runtime.
- Edge cases: provider values are passed unchanged to the existing host component. Unknown-provider artwork behavior is unverified and unchanged by this work.
- Check running, permission, failed, unread, seen, and provider changes. Seen completion retains its icon.
- Retries, timeouts, concurrency and recovery are n/a to stateless rendering; existing host hooks supply updates.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation and detection |
| --- | --- | --- | --- |
| Badge outside slot or over label | Low | Unreadable row | Browser geometry assertions at narrow/wide sizes |
| Status becomes monochrome | Low | Lost status cue | Separate mute wrappers and browser color assertion |
| Host provider missing artwork | Existing | Unknown host rendering | Delegate unchanged to the same host ProviderIcon as regular rows; no fallback claim |

## Acceptance criteria

- Given a running sub-agent, when rendered, then its provider icon and one lower-right status spinner appear.
- Given permission, failure or unread completion, when status updates, then the corresponding existing badge appears.
- Given a seen completion, when rendered, then provider remains and no badge appears.
- Given a provider update, when rendered, then artwork matches the child, not its parent.
- Given a regular chat, when rendered, then its existing source/provider tile stays unchanged.
- Given narrow width or inactive muting, when rendered, then no horizontal overflow occurs and status retains its color.

## Rollout and rollback

Local fixture only; no release or installation. Entry gate: red test proves omission. Exit gate: browser assertions, typecheck and full suite pass. Abort on regression or altered regular rows. No flag needed for an unreleased local presentation change. Restore the previous sub-agent branch and remove the new component to undo; no persistent side effects.

## Parts

| File | Action | Why |
| --- | --- | --- |
| client/sidebar-view.tsx | change | Compose provider and status in the sub-agent-only branch |
| client/sidebar-information.browser.test.ts | change | Real row regression coverage |

### Provider icon and status badge

Walking skeleton: n/a, one presentation layer. Depends on: none.

- [x] Add browser assertion and observe failure for missing provider icon. Restoring the old branch after correcting fixture visibility produced the same missing-provider failure.
- [x] Implement sub-agent-only icon and verify status geometry, transitions, muting and regular-row guardrail.
- [x] Run typecheck, affected browser test and full suite; inspect screenshots. Serial full suite: 386 files passed, 4 skipped; 2645 tests passed, 36 skipped; 321.65 seconds. After review-only test changes, both affected browser tests and TypeScript passed again. Browser provider artwork is stubbed; real host artwork and native devices were not visually checked.

## Independent check

Independent: present as is, 2 must-verify fixes applied, not re-checked. All core structure and scope criteria passed. Removed the unsupported unknown-provider fallback claim. Required a non-skipped browser execution and added explicit accessibility and reduced-motion assertions. Notes applied: explicit users, numeric guardrail, check date, budget, and split checklist. Updated file scope to keep composition beside the private mute wrapper.

## Changes made

Implementation and browser regression coverage written. The old branch was restored temporarily: the regression failed with provider count 0 instead of 1. The provider branch was restored afterward. Final checks pending.

Fresh diff review found no renderer defect. Its must-verify motion test gap was fixed: the fixture now installs the real shared stylesheet only during the motion check and asserts normal animation before reduced motion. Its mute-ancestor note was fixed by checking through all ancestors and checking provider opacity too. Both affected browser tests passed afterward; TypeScript and git diff checks passed.

Full-suite parallel run had two failures outside changed files: a chat-brief assertion after a fixed 30ms settle wait, and an MCP-store 5s timeout. Both files passed isolated without source changes. The serial full suite passed: 2645 passed, 36 skipped in 321.65 seconds. This supports scheduling sensitivity but does not prove the cause. No server code or assertions were changed.

Verification logs are under /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/: subagent-suite-serial.log, subagent-reviewed-final.log, subagent-reviewed-types.log, and subagent-mutant.log. Full suite ran against final production code; the subsequent edits strengthened browser assertions only, and those browser tests passed separately afterward.

## Open questions

None for implementation. Release v0.223.8 and update the existing local installation. No worktree or branch deletion.
