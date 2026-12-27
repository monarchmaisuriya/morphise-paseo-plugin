# Accurate recorded task lists

Date: 2026-12-27 13:33
Status: decided under scoped autonomous task; independent check passed
Mode: explore options
Question: How can Activities show the latest recorded tasks without representing an old list as current execution?
Scope: Morphise plan readers, Activities cache/merge and presentation. No upstream provider changes, inferred plans, agent messages or user-history rewrites.

## Bottom line

Keep source context with the latest committed task snapshot. Show a list from an earlier request as recorded history, never current running work. Support the exact OpenCode native snapshot shape at the existing shared read boundary. Confidence high for the inspected stale-list mechanism, moderate for cross-provider coverage.

## Problem, framed

- What: Activities shows old project-porting steps while the latest request is unrelated swarm work.
- Why: it must help the reader understand current work, not imply that an agent's old task-list report is current execution.
- Who: anyone using a long-running or provider-switched chat.
- When: after later requests without task updates, explicit clearing, reconnect or history paging.
- Where: provider timeline -> shared parser -> persisted brief -> Activities card.
- Which: Paseo 0.22.4, OpenCode 2.5.1 and this repository at 5193a71.
- How: preserve snapshot provenance and replace semantics; expose uncertainty instead of synthesizing tasks.
- How much: bounded local change, no new dependency, service or model call.

## Evidence

1. Strong, primary runtime: authenticated `paseo logs <affected-id> --tail 50000 --json` returned 15,298 items, 19 normalized task snapshots. The latest is followed by 10,854 entries and 311 prompts. No newer native task write exists in the inspected timeline. Raw private evidence is outside git, in the investigation file's evidence path. This rules out lost newer snapshots as this chat's explanation.
2. Strong, primary source: /Users/monarchmaisuriya/Experiment/morphise-current-steps/shared/chat-brief.ts:307-310,395-415 selects newest task row but drops its source; nonempty fallback resurrects explicitly cleared tasks.
3. Strong, primary source: /Users/monarchmaisuriya/Experiment/morphise-current-steps/client/activities-panel.tsx:451-452 assigns a running display using the chat's live state, not task evidence.
4. Strong, primary upstream: [OpenCode 2.5.1 todo tool](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/core/src/tool/plugin/todo.ts) accepts full `todos` lists with content/status, including cancelled. Its output preserves that list. [App selector](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/app/src/session/composer/todos.ts) explicitly reads the latest completed write before revert; this tool keeps no independent server state. Empty clears it.
5. Strong, primary upstream: [Paseo 0.22.4 detail parser](https://github.com/getpaseo/paseo/blob/v0.22.4/packages/server/src/server/agent/providers/opencode/tool-call-detail-parser.ts) has no native todo branch; its unknown detail preserves input/output. Therefore shared Morphise readers must understand this existing public timeline shape, or need an upstream release before supporting it.
6. Strong, primary upstream: [Paseo 0.22.4 timeline handle](https://github.com/getpaseo/paseo/blob/v0.22.4/packages/client/src/index.ts) documents refetch, live-only subscribe, replacement, rewind and subscription_restored. Current unversioned docs also describe helpers absent from installed 0.22.4; they are excluded.
7. Strong, local experiment: `npm test -- shared/current-steps.test.ts` fails because a later empty snapshot yields the old in_progress task. Baseline affected tests pass. No claim that existing tests covered this case.

## Options

| Criterion | Retain source and label recorded state | Discard tasks on every new request | Upstream normalization only |
| --- | --- | --- | --- |
| How | Shared snapshot reader, source metadata, explicit clear, historical presentation | Clear visible steps at new prompt | Change Paseo provider mapper |
| Fit | Extends existing parser and brief owner | Small local edit | Outside this repository |
| Gives up | Cannot decide semantic continuity across prompts; says so | Loses useful continuation plans | Does not fix cache resurrection or false running |
| Cost/risk | Assumed 2-6 hours; additive cached metadata | Assumed under 1 hour; incomplete behavior | Unbounded upstream release dependency |
| Failure condition | Source unavailable: show freshness unknown | Ordinary continuation | Same stale list still misrepresented |
| Undo | Code rollback; extra cached fields ignored | Code rollback | Requires host rollback |
| Completeness | 9/10 for recorded facts; no inferred plan | 5/10 | 4/10 for reported defect |

RECOMMENDATION: retain source and label recorded state, because it preserves evidence without claiming unobserved work.

## Limits

No semantic classifier can prove that a new prompt continues the old plan. Treat source-request mismatch as unconfirmed, not obsolete or deleted. No task publication means no current task list; Markdown plans and prose are not silently converted to authoritative tasks. Native cancelled tasks must stay distinct from completed. Cross-provider source gaps remain visible.

## Method

Research budget up to 60 minutes, stopped once contract evidence ruled out missing newer tasks for the inspected chat. Five distinct primary source/code areas plus direct runtime evidence were used; no vendor-performance claims or benchmarks. Independent upstream-contract thread cross-checked public version tags with installed Paseo code. Local parser/cache/UI trace and full history read supplied the contrasting evidence. Known: source-list age and absence of newer writes. Unknown: whether future providers publish tasks; never assumed.

## Independent check

Independent: present as is. All 12 research rubric criteria passed. Source/runtime claims and aggregate counts independently checked. Plan-specific findings are recorded in the plan; no research findings remain open.
