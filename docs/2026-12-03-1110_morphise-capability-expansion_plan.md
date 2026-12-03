# Morphise conversation, agent and HTML rendering expansion

- Date: 2026-12-03 11:10
- Status: in progress. Releases through 0.103.0 delivered; provider summaries under verification. Remaining capability gates and unimplemented work are listed in Current capability status below. English-only interface delivered; translation services and full-product localization excluded. User content stays unchanged.
- Repo: morphise. Original baseline: 0.95.0. Current release: 0.103.0; source revalidated for every implementation slice.
- Files: existing owners and proposed new modules listed under Parts; adjacent tests and current behavior documented in each implementation slice.
- Subagents: independent scoped reviews; implementation remains in the author session.

## Context and problem

People should inspect conversations and agent work without losing their place, use the missing capabilities identified in the Better Paseo comparison, and interact with HTML pages without avoidable resets or ambiguous failures. Product language must describe Morphise capabilities, not upstream implementation names. Credit and licence duties remain intact.

This is a complete scope and sequencing plan, not a claim that all host capabilities have been validated or that all parts are implementation-ready. The readiness table names the bounded checks required before each affected part can begin. Work must not substitute a plausible unsupported API for a missing contract.

## Goals / Non-goals

- Cover every row in the gap inventory with a target, owner, verification and disposition; nothing silently omitted.
- Improve HTML interaction, recovery, sizing, exports and validation while preserving existing saved pages and image-folder boundaries.
- Use Morphise names in feature labels, help, logs and current usage documentation. Preserve upstream names only in credit/licence/provenance contexts and compatibility internals that cannot safely be renamed yet.
- Preserve the selected theme, independent loaders, existing features, saved settings and native chat actions by default.
- Success metric: every coverage row below is either verified delivered or explicitly blocked with the exact missing host prerequisite. A blocked row is not delivered parity.
- Guardrails: zero automatic translation requests, zero preview-triggered commands/prompts, zero silent saved-value loss, zero cross-host result reuse, zero removal of required attribution.
- Check date: planning completeness on 2026-12-03; implementation behavioral metrics are checked at each release and again seven calendar days after that release. No invented launch date.
- Non-goals: replacing the app, a new visual identity, silently installing fonts/browser tools, replacing every renderer at once, automatic provider updates, running arbitrary page code in the parent app, broad source-directory renames, deleting historical records, implementing unavailable host APIs by importing internals.

## Original baseline evidence (before implementation)

### Verified owners and assumptions

| Owner / function | Existing behavior and assumption | Evidence |
| --- | --- | --- |
| Settings and profile forms | Shared draft, validation, revision/conflict and autosave own edits; new previews must not create another save owner | client/forms/fields.tsx:346-445; client/forms/autosave.ts:21-57 |
| Timeline transformation | Ordinary prompts/replies deliberately stay native; row registration handles tools/thoughts/plans/notices | client/polish/rows/register.ts:1-6,71-96 |
| Details | One selected output/diff/file in a workspace tab; copy and line numbers exist | client/details-panel.tsx:10-24,62-94 |
| Hover | Available only on web with an actual hover pointer | client/polish/rows/hover-preview.tsx:12-24 |
| Agent titles | Provider/model/prompt settings, explicit generation, running/done/failed polling | shared/agent-titles.ts:14-35; client/agents-board/title-button.tsx:11-64 |
| Agent board | Existing lanes, filters, ordinary child-agent relations and device-only Clear; avoid duplicating it | shared/agents-board.ts:13-80,121-154; client/agents-board/board.tsx:351-389 |
| HTML item | Native clients receive a named placeholder. Full screen mounts a second frame and restarts interaction state | client/polish/pages/html-item.tsx:46-51,111-114,196-207 |
| Stored HTML | Read failures and missing pages share the same null display path; no retry distinction in this component | client/polish/pages/html-item.tsx:55-75,224-253 |
| Frame | Inline theme updates avoid reload; height is reported through validated messages; recent size cache is bounded to 50 | client/polish/pages/web/html-frame.ts:39,106-162 |
| Frame interaction | Source/focus checks, activation and rate limits guard composer insertion; it never sends | client/polish/pages/frame.ts:72-133; web/html-frame.ts:129-145 |
| HTML policy | No same-origin sandbox; scripts/popups permitted. Content policy blocks fetch connections but allows HTTPS scripts/styles/fonts, which can still disclose data through URLs | client/polish/pages/frame.ts:19-20; shared/polish/page.ts:150-155 |
| HTML tools | Per-folder tokens are inserted into provider configuration under legacy server name; renderer identifies historical tool names | shared/polish/html.ts:9-25; server/polish/pages.register.ts:31-61 |
| Layout checker | Optional browser, fixed dark theme, primary widths 700/360, additional height widths, 15s execution deadline; unavailable checker yields undefined | server/polish/pages/page-check.ts:13-24,191-210,288-331 |
| Publication | Source checks, optional runtime check and force mode; tool output can say unchecked; storage failure is logged | server/polish/pages/html-tool.ts:224-249 |
| Product wording | Feature help and theme display names still contain upstream branding; source/licence credits are separate | client/forms/polish-tabs.tsx:Restyle section; client/forms/tabs.tsx:869,1211; NOTICE.md:17-19 |

All table entries are [verified: cited source locations read during comparison/planning]. Negative capability findings remain inferred from the comparison's source searches, not proof about every host feature. The full comparison is [2026-12-03-0049_better-paseo-feature-gaps_research.md](2026-12-03-0049_better-paseo-feature-gaps_research.md). Its source baseline is 0.94.0; 0.95.0 adds branches/loaders, not the compared capability families. Revalidate before each part.

### Context and trust boundaries

```text
Person -> Morphise controls (changed) -> existing Paseo host API
                 |
                 +-> title request -> helper owner (changed) -> configured provider
                 +-> rendered page session (changed)
                           | sandbox boundary
                           +-> untrusted HTML/scripts
                               | validated message boundary
                               +-> explicit draft insertion, never send

Plugin client <-> typed plugin contracts <-> daemon handlers (changed)
                                                +-> own persisted settings/assets
                                                +-> verified project/session records
```

## Options considered

| Driver | Incremental native Morphise expansion (recommended) | Broad upstream renderer transplant | Leave native ownership everywhere |
| --- | --- | --- | --- |
| How | Extend current owners; adapt specific upstream features | Import upstream timeline/board stack and bridge settings | Implement only host API wrappers |
| Code fit | Keeps existing forms, details, board, pages and loaders | Duplicates or replaces working systems | Fits host, but cannot supply all gaps |
| Gives up | Instant visual parity; more focused integration work | Native action compatibility and smaller blast radius | Requested inspection/rendering capabilities |
| Effort assumption | 25-45 engineering days, split into bounded parts | 30-55 days including migrations/regression repair | 8-15 days but incomplete |
| Risk / reversibility | Per-capability switches and additive schemas | Large renderer/state migration; harder rollback | Low risk, fails full scope |
| Failure | A host prerequisite blocks a named capability | Fork/rewind/images/permissions or old settings regress | Gaps remain hidden behind parity claim |
| Evidence | Existing owners above | Comparison full-reply ownership tradeoff, inventory row below | Current SDK native HTML limitation below |
| Completeness | 9/10 pending capability gates | 7/10 until host action parity proved | 4/10 for requested scope |

RECOMMENDATION: incremental expansion, because each capability can improve without replacing its existing owner. Estimates are assumptions, not measured commitments. This comparison is the options exploration required before a complex implementation; the recommendation remains proposed, not a silently accepted architecture choice.

## Decision

- [decided] Include all non-language gaps plus HTML improvements and Morphise-native terminology. Translation services and whole-product localization excluded; interface English-only.
- [proposed] Extend current owners incrementally. Native prompts/replies stay default; optional Morphise rendering is a separate capability with an exact attachment/Fork/rewind compatibility gate.
- [proposed] New networking, model helpers and external application launching default off or require an explicit per-action request. No automatic software updates or service fallback without consent.
- [proposed] Use one versioned HTML session boundary across inline/full-screen/detail views. Do not serialize arbitrary runtime JavaScript state; preserve the mounted frame where supported, or explicitly disclose a restart.
- [proposed] Preserve old protocol identifiers as compatibility aliases while new calls use Morphise naming. No search-and-replace of saved keys, transcript names, token locations, CSS markers or cache paths.
- [proposed] HTML theme/layout styling stays independent from app appearance. Support both normal themed reports and deliberate UI mock-ups through an explicit rendering mode; do not weaken sandbox permissions to improve appearance.
- [proposed] Keep every feature configurable and searchable with a safe local preview or honest behavior explanation.

Architecturally significant choices are proposed in [ADR 0001](adr/0001-html-session-and-legacy-protocol.md). Native renderer dependencies and native-action parity still require exact contracts before dependent implementation. Translation services are excluded.

## Cost and scope

Planning budget: one focused source pass plus independent check. Implementation estimate: 25-45 engineering days, uncertain until host/native trials finish; no similar measured migration establishes a narrower estimate. Each numbered workstream below must be split into tasks no larger than one engineering day before its write-scope approval. Avoid a single giant release. Reassess after the first two workstreams and the HTML/native trials. Cut decorative transitions first, never preservation, security, error handling or tests. If the budget fails, report unbuilt rows rather than marking full parity complete.

Blast radius: timeline rendering, agent detail/action ownership, host/device preferences, HTML scripts and assets, helper lifecycle, file/editor opening, settings and current docs. Existing local Tasks, branch cleanup, reminders, checkpoints and loader behavior are regression guardrails, not rewrite targets.

## Design

### Complete coverage and ownership

Proposed new paths below are **new design names**, not claims that those files exist.

| Gap / requested improvement | Target and preservation rule | Existing owner / proposed modules | Done condition |
| --- | --- | --- | --- |
| Content translation | Excluded from remaining scope | No new translation modules or services | No translation networking added |
| Adaptive block details | Drawer/floating/side presentation, previous/next, full screen, wrap/raw/render, follow-tail with resume; reuse one selected-block owner | client/details-panel.tsx, new client/block-session.ts | Same block/scroll/selection survives size changes; controls keyboard accessible; removed history block reported |
| Resizable/touch previews | Move/resize/maximize where pointer-capable, long-press read-only preview on touch, live checklist window and Markdown/raw fence preview | client/polish/rows/hover-preview.tsx; new preview-shell modules | No hover-only dependence on touch; changing view does not invoke a tool or wake finished agents solely for preview |
| Timeline find | Loaded rendered content search, count/highlight and next/previous; distinguish unloaded history and native find | new client/polish/web/timeline-find.ts | Correct focused split pane; keyboard routing restores host behavior on disable/unload; no hidden transcript/network scan |
| Quick timeline modes | Simple/Standard/Detailed preset UI and command; granular settings preserved as Custom, never irreversibly overwritten | shared/chat-view.ts; client/sections.tsx; new shared/timeline-modes.ts | Round-trip to Custom restores prior granular choices; no duplicate row transformers |
| Automatic title improvements | Optional first-prompt generation, streaming preview, apply/undo, explicit model/thinking controls, manual rename wins | shared/agent-titles.ts; server/titles.ts; title-button.tsx | Once-per-canonical-first-turn; crash retries never duplicate helpers; undo compares currently applied title; cost disclosed |
| Provider-native subagents | Read-only provider children without duplicate host-agent cards; parent link, child error/permission state; unknown facts stay unknown | agents-board/data.ts/card.tsx/details.tsx; new server/provider-subagents/ | Stable parent/child identity and host scope; no child mutating controls; missing Codex facts use host first, bounded adapter only if validated |
| Provider updates | Manual installed/latest status with verified command hints; optional once-per-day checks only after enable; never install | new shared/provider-updates.ts and server/provider-updates/ | Offline/malformed/unsupported shows Unknown, not Current; no package install or version shell interpolation |
| Tables | Copy rendered/selected table as image where supported; native cell/range selection; existing Markdown copy/add-to-composer retained | client/polish/web/tables.ts; new native table adapter | Correct headers/order and selection; capability-based image copy, truthful unsupported state |
| Image viewer | Continuous zoom, pinch/wheel, pan/reset/swipe-dismiss; broaden formats only after safe decoder checks | client/polish/media/views.tsx; server/polish/media/image.ts | Pointer anchoring and bounded decode; format errors visible; no native gesture claim from web-only run |
| Editor targeting | Explicit discovered editor/default app choice, file/line opening; retain Details and Reveal as separate actions | server/files.ts; new shared/editor-targets.ts | Registered/validated targets only, argument arrays, executable/script files reveal rather than accidentally run; remote-host warning |
| Specialized cards | Paginated question transcripts, recorded answers/raw fallback; typed provider hub/GitHub/system notices | shared/chat-view.ts; polish/rows/model.ts/tool-row.tsx; new provider adapters | Unsupported payload stays visible as generic text/raw, never becomes an actionable permission button |
| Optional reply/prompt rendering | Morphise Markdown and prompt presentation, turn-detail footer, explicit custom typography/mobile inline code | new client/conversation-rendering/; existing native renderer remains default | Preserve supported attachments; hand unsupported items to host; clearly mark any unavailable native Fork/rewind before enabling; cannot claim exact parity until verified |
| Board refinements | Unarchive, explicit parent-only vs parent+children stop, supported host mark-read, adaptive/resizable detail panels | agents-board/board.tsx/details.tsx; shared/agent-actions.ts | Review immutable target set, per-target outcomes; retain device Clear with distinct label; unsupported host actions remain disabled with reason |
| Localization | English-only interface | Remove non-English dictionaries and app-locale subscriptions | English messages regardless of Paseo locale; user content unchanged |
| Morphise vocabulary | Rename feature explanations/theme labels/tool presentation; isolate upstream references to credit/provenance | forms/tabs.tsx/polish-tabs.tsx; README.md/OVERVIEW.md; new terminology test | Rendered normal settings contain no upstream brand outside Credits; required notices unchanged |
| HTML interaction continuity | One logical page instance across inline/full-screen, retained filters/player state, clear replaced-page navigation | html-item.tsx; web/html-frame.ts; new client/pages/session.ts | Change filter/type text -> full screen -> back preserves state and focus without hidden second script execution |
| HTML loading/recovery | Loading, ready, missing, read-error, script-error, unsupported separated; Retry/Reload source/Copy raw available where safe | html-item.tsx; storedPage contract | Network failure is not labelled missing; stale loads ignored; retry does not mutate stored source |
| HTML sizing/performance | Width-aware reporting, stable initial height, bounded image decoding, cancellable reads, deferred offscreen initialization | frame.ts; web/html-frame.ts; image inliner | No chat-scroll oscillation on filter/theme/resize; explicit fixture thresholds below |
| HTML visual quality | Responsive toolbar overflow, accessible names/focus, light/dark/zoom, report vs mock-up styling modes | page.ts/page-kit; html-item.tsx; guide.ts | Tables/chart labels fit 360/700/1280; user mock-up CSS respected only within page, no app restyle dependency |
| HTML check/export consistency | Typed check outcomes, real ready signals, source/version/viewport identity; screenshots and SVG exports of correct active instance | html-tool.ts/page-check.ts; frame.ts; HtmlFrame exporter | Passed/failed/unavailable never conflated; export requests settle on timeout/unmount; no leaked pending timers |
| HTML security/native access | Strict message schema/source/session; no origin relaxation; explicit library/network policy; supported native snapshot/open fallback | frame.ts/page.ts/pages.register.ts; new page artifact metadata | Forged frame/old-session messages ignored; native fallback real and labelled; no unsupported WebView import |

### HTML implementation details

1. **Frame lifecycle:** own by selected host + agent + page ID + source revision, not just source HTML hash. Keep at most the visible page session mounted plus a bounded recently used metadata cache; no unlimited hidden active frames. Full-screen presentation must relocate/present the existing browsing context, not clone it. Prototype mount ownership before broad changes; if a platform remounts, keep the old behavior explicitly labelled until a verified path exists.
2. **Measurement:** preserve current grow-only behavior at a stable width during animation, but distinguish deliberate settled content changes from animation noise with a request/revision ID. Clamp finite positive width/height; ignore stale reports. Test expanded/collapsed details, fonts/images loading late and viewport changes. Do not guess success from iframe load events alone.
3. **Recovery:** stored-page result becomes an additive typed response or new versioned contract; old contract remains until old callers are compatible. Missing is a confirmed absent artifact; read failure has retry. Error logs exclude page bodies/tokens. Script failures show an error state without deleting source.
4. **Runtime readiness:** page boot sends an explicit ready/failure capability message tied to session. Optional helpers/fonts signal readiness within a bounded deadline; no unconditional sleep as proof the layout settled. Checker failure and source failure are distinct. Do not launch a permanent warm browser before measuring a need.
5. **Styling modes:** themed report default retains current native text/control look. Explicit UI mock-up mode allows page-authored component appearance within the sandbox. Avoid using force as an undocumented styling mode. Version policy metadata so an old stored page keeps its original appearance unless explicitly rerendered.
6. **Resources:** current external script/style/font permissions are not “offline.” Proposed new pages default to bundled/self-contained helpers; optional external resources require recorded origins and a clear disclosure. Legacy pages keep a labelled legacy policy or explicit opt-in reopening. User-approved local translation endpoints are a separate boundary, not blanket private-network access for pages.
7. **Native:** current SDK declaration inspection found Markdown, not an embeddable WebView. The same SDK exports DocumentFrame({ url, testID? }), described as an isolated local-document frame [verified: node_modules/@getpaseo/plugin/dist/client/ui.d.ts:161-165]. Its native support, reachable URL transport, script behavior, sandbox/permissions and remount semantics must be read in matching host implementation/docs and trialled before choosing a path. Native HTML interactivity is therefore an unresolved host-capability gate, not a proven missing API. Initial supported behavior is a verified static image/text fallback and deliberate external opening if the selected host provides a reachable route; never claim daemon localhost is phone localhost. Do not expose unauthenticated remote pages to work around the missing API.

### Contract and naming parity

Product glossary for implementation: **Morphise appearance** (optional app styling), **Conversation rows** (tools/thoughts/notices), **Working indicator** (chat loader), **Sidebar status indicator** (workspace/agent state), **Morphise pages** (interactive HTML), **Page preview** (unpublished check), **Page guide** (authoring rules), **Block details** (selected timeline content), **Agents** (agent board), and **Tasks** (local task board). Do not call the local task board an agent board. Credits retains original project titles. Existing displayed controls remain searchable by their former wording during the transition; aliases belong in topic metadata, not duplicate settings.

Concrete naming sweep includes restart/update strings, phone row labels, theme copy help, command prefixes and both language dictionaries, not just one settings heading. Those upstream names remain in current message values. [verified: shared/polish/i18n.ts:43,136-138,282,532-553,591,819] Display-name cleanup keeps preset IDs such as the existing polish-prefixed keys unchanged; the visible Dusk suffix changes, not the stored palette identity. [verified: client/forms/tabs.tsx:1210-1211]

| Item | Current | Planned | Status / compatibility |
| --- | --- | --- | --- |
| Product feature name | Upstream name in some settings help/theme names | Morphise appearance / Morphise pages / Morphise working indicators | Display-only renamed; exact glossary tested |
| HTML server config key | legacy chat_polish | Proposed morphise_pages for new sessions | Add canonical + recognize legacy; do not register duplicate tool sets in same agent |
| Tool names | html_render / html_guide / html_preview | Keep tool verbs, Morphise display titles | Same, preserving prompts/transcripts |
| Existing calls/pages | Legacy server-prefixed tool IDs, hashes, cache | Both name forms recognized, same stored data accessible | Compatible; no destructive rekey |
| Frame protocol | cp-html-* | Internal compatibility protocol first; optional versioned Morphise envelope later | Not a blind rename; accepts old saved boot messages only with proper session/source checks |
| CSS/data keys | cp-* and polish settings namespaces | Remain internal compatibility until separately migrated | Same; not normal product wording |
| Attribution | NOTICE, Credits, provenance comments | Preserved with source/copyright/licence | Same; no credit removal |
| Historical docs/changelog | Historical source names | Not rewritten wholesale; new/current user docs use Morphise terms | Historical evidence remains; clarify if “all files” later becomes a separate requirement |
| Native reply controls | Owned by host | Default host ownership; optional renderer only after parity gate | Potentially changed opt-in, not silently removed |

### Quality, reliability and safety checklist

1. Safe defaults: new network/auto-title/editor operations off until explicit enable; empty endpoint/model means unavailable, never public fallback. No empty/zero unlimited security limits. Timeline mode defaults to current Custom-equivalent behavior.
2. Contracts: additive/versioned settings and typed RPC; retain legacy readers/tool aliases. Reject invalid security configuration, do not silently default credentials. Old plugin rollback must not erase unknown new fields through a save; compatibility test or stop that downgrade write.
3. Scenarios: 360/390/700/1280 widths, light/dark, 200% zoom, reduced motion; no page-wide horizontal overflow except explicitly scrollable data region. Target <2px settled-frame jitter over ten reports in fixed animation fixtures; UI input response p95 <100ms for a local 1,000-row synthetic timeline, measured with hardware/browser recorded. Budgets are proposed acceptance targets, not current performance claims.
4. Reliability: explicit failure/status at every boundary, no silent cross-host fallback. Store tests inject interruption before/after replacement and document whether crash recovery is durable; no untested zero-loss claim. Target at least 99% successful local fixture opens over a deterministic 100-case corpus, and no failures in required security cases; investigate each required-case failure before release.
5. Threat model: source spoofing/session replay, HTML/script content crossing sandbox, translation credential forwarding, hostile endpoint redirects/DNS, helper prompt injection, editor argument injection, stale bulk-action scope. Mitigate with exact identities, validated bounded contracts, network policy, no automatic send, no tools for translation requests, origin-bound secrets and explicit target snapshots. Each gets a negative test in its owning part.
6. Views: context/container boundaries in the diagram above. Client owns presentation/session; daemon owns files/secrets/processes; host owns permissions and tabs; page owns only sandbox content.
7. Observability: local structured operation/status/error logs without transcript/secret bodies; visible state and per-action outcomes. Any cross-host data, unexpected outbound request or native-action removal aborts/rolls back that capability immediately. No telemetry added.
8. Accessibility/privacy: WCAG 2.2 AA target, labelled preview vs real action, keyboard focus/return, screen-reader state, touch targets 44px for newly built touch controls. Transcript translation result cache in memory only, bounded/cleared on host switch; no page state copied to arbitrary browser storage. Model helper costs disclosed.
9. Experiments: no live A/B test. Bounded local feasibility trials only, with synthetic data and explicit recorded results.
10. Prerequisites: installed SDK 0.18.2; matching official docs plus declarations; browser/native capability trials; pinned upstream reference and licence. Translation endpoint/provider data source and platform editor commands require validation before adapter implementation.
11. Edges: empty/malformed/max input; duplicated/reordered/cancelled requests; hostile Unicode/long paths; deleted history, closed/archived agents, no composer, offline host, denied clipboard; missing fonts/browser/library; stale saved profile, concurrent renames and mixed plugin versions. Show recoverable reason, keep source/draft, no automatic destructive retry.
12. Shared-layer trial: real tool row, reasoning, checklist, Markdown fence, live HTML, settings preview, agent details. Verify hooks inside the correct host context and no RPC from pure previews.
13. Margins: start with existing page input and execution bounds rather than increasing them. Translation proposed 20,000 characters per request, 30s deadline, max two concurrent jobs, 100-entry/2MiB memory cache; validate chosen service limits before finalizing. No hidden truncation or partial-success claim.
14. Growth: extend adapters only after real examples require them; no general unbounded renderer/plugin framework.

Design sources used: orchestrator references/design.md; design/ADAPTATIONS.md; design/impeccable/WORKFLOW.md; reference/shape.md and clarify.md. Automatic source launcher skipped under adaptations. Source inspection only in planning, no rendered quality claim.

## Risks and mitigations

| Risk | Likelihood / impact | Mitigation / detection |
| --- | --- | --- |
| Whole roadmap mistaken for executable detail | High / rework | Readiness table and explicit part gates; do not start a blocked part |
| Native host API absent | Medium / missing parity | Trial against matching SDK; support labelled fallback; no private imports |
| Translation leaks sensitive text/key | Medium / high | Off by default, explicit destination/consent, no automatic fallback, origin-bound secret, redirect tests |
| Reply renderer removes native affordance | High / high | Native default; per-item fallback and explicit compatibility screen; gate optional renderer |
| Full-screen remount loses state | Confirmed current behavior / medium | Single-frame trial and instance-count/state tests |
| HTML policy tightening breaks old reports | Medium / medium | Versioned metadata, legacy reader, no in-place rewrite of stored HTML |
| Unrestricted mock-up styling reaches app | Low / high | Sandbox-scoped mode only, boundary regression tests |
| New display terms break historical calls | Medium / high | Add alias first, dual reader, issue only one canonical new tool set |
| Helpers consume tokens or apply stale title | Medium / medium | Explicit enable/budget/canonical first-turn, manual-rename fences, preview/undo |
| Incomplete subagent facts presented as known | Medium / medium | Host-first facts and Unknown; no parent model substitution |

## Acceptance criteria

- Given the inventory, when reviewing the implementation tracker, every row has an owner, readiness state, test and delivered/blocked result.
- Given normal feature UI, current help or tool titles, when searching/rendering text, only Morphise product terms appear; attribution/legacy internals remain allowlisted.
- Given old page transcripts/configuration, when upgrading, pages render and tokens remain confined to their verified folder; no duplicate tool registrations.
- Given page filter/input/player state, when entering/leaving full screen or changing theme, state/focus persists and only one page script instance runs where the platform gate passed.
- Given a load failure, when inspecting a page, read error differs from confirmed missing; Retry retains source and cannot send a prompt.
- Given malformed/forged/stale-session frame messages, no link/composer/key/export effect occurs; valid explicit asks fill only, never send.
- Given an opted-out translation or automatic-title setting, mounting/search/preview produces no external request or helper launch.
- Given a title changes manually during generation or undo, the manual value wins and the stale action reports conflict.
- Given a native unsupported operation, controls explain capability limits rather than throw, hide content or imitate success.
- Given each feature is delivered, its coverage-table done condition and happy/error/cancel/mixed-version tests pass; unmet gates remain visibly blocked, not marked complete.
- Given release candidate, typecheck, targeted and full suite, cross-platform matrix and independent review pass; exact source revision is released/updated/registry-pinned only after approval for implementation/delivery.

## Rollout and rollback

No release in the planning task. During implementation use feature branches/worktrees under the repository rules, preserve unrelated user files. Ship naming/legacy readers before canonical new writers. Ship local presentation before network/helper features. Each capability starts opt-in unless it is a compatible recovery/accessibility fix, and has a clear disable path; rollout switches are removed only after compatibility corpus and native checks pass. Existing native renderer and prior record readers remain rollback paths, not deleted in the same release.

Last verified baseline from this conversation is v0.95.0; re-read actual installed/source versions before work. Roll back individual capability via its owner, then exact prior plugin pin if necessary. Restore old readers before old writes; never drop unknown settings or delete artifacts for rollback. A translation already transmitted or helper tokens spent cannot be undone. Report those limits in release notes. No cleanup of retained attribution, old cache or historical plans without explicit authorization.

## Parts

### Readiness and dependency gates

| Workstream | Readiness | Entry gate / output |
| --- | --- | --- |
| Terminology and compatibility inventory | Ready to detail | Enumerate actual visible strings vs credits/legacy IDs, add failing terminology/old-call tests |
| Inspection/navigation | Needs bounded prototype | Actual host row lifecycle, split-pane find and single details owner verified |
| HTML session/render quality | Needs bounded prototype | Single-frame full-screen/state retention and check-policy versioning verified before renderer edits |
| Titles/board actions | Needs exact host contract refresh | Canonical first-turn, unarchive, attention and child stop APIs verified; automatic title helpers additionally require provider-specific enforceable tool denial or demonstrated containment with negative tests. Existing empty-folder/no-tools-prompt behavior is not proof; unsupported providers remain blocked for automatic titles |
| Provider child/update adapters | Needs source contracts | Supported provider facts/version sources verified; no guessed CLI flags |
| Translation | Excluded | No service, credentials or translation requests added |
| Native tables/images/fonts | Needs platform capability run | Native event/clipboard/decoder APIs demonstrated; otherwise explicit blocker |
| Optional full conversation renderer | Blocked on native-action parity | Attachment/Fork/rewind behavior table and fallback verified |
| Localization | English-only | Remove Chinese product messages and locale-following wiring; retain English message lookup |
| Integration/release | Blocked until required part gates | Corpus/test matrix and independent check with no unresolved unsafe behavior |

### File scope

| Files / folders | Operation | Purpose |
| --- | --- | --- |
| client/forms/tabs.tsx, polish-tabs.tsx; README.md, OVERVIEW.md; shared/polish/i18n.ts | change | Morphise terms, credit separation, discoverable controls |
| shared/polish/html.ts; client/polish/pages/html-rows.ts; server/polish/pages.register.ts | compatible change | Canonical server naming plus historical recognition/token reuse |
| client/details-panel.tsx; client/polish/rows/; new client/block-session.ts | change/create | Unified details/navigation/preview ownership |
| new client/polish/web/timeline-find.ts; shared/chat-view.ts; client/sections.tsx | change/create | Find and quick modes |
| client/polish/pages/{html-item.tsx,frame.ts,web/html-frame.ts}; new client/pages/session.ts | change/create | HTML lifecycle, sizing/error/export recovery |
| shared/polish/{page.ts,page-kit.ts,html.ts}; server/polish/pages/{html-tool.ts,page-check.ts,guide.ts} | change | Rendering mode, check outcome, versioned policy and guidance |
| shared/agent-titles.ts; server/titles.ts; client/agents-board/{title-button.tsx,board.tsx,details.tsx,data.ts,card.tsx} | change | Title/board/subagent refinements |
| new shared/provider-updates.ts, server/provider-updates/, server/provider-subagents/ | create after gate | Bounded supported adapters |
| client/polish/{media/views.tsx,web/tables.ts}; server/files.ts; new shared/editor-targets.ts | change/create | Native/table/image/editor behavior |
| new client/conversation-rendering/ | create after gate | Optional renderer only after native-action parity |
| adjacent *.test.ts/*.browser.test.ts and native harness tests (new where absent) | change/create | Actual owner/host boundaries, not only static samples |
| index.client.tsx, index.server.ts; shared/client settings directory; NOTICE.md and release files | change only when needed | Register/remove owners, discoverability, legal/version record |

### Terminology and compatibility foundation
- [ ] First executable slice (estimated half to one engineering day): change only visible message values and help/theme display names in shared/polish/i18n.ts, client/forms/tabs.tsx, client/forms/polish-tabs.tsx, README.md and OVERVIEW.md. Preserve the Credits entry, NOTICE.md, copyright/source-attribution headers, historical changelog and every saved key. Do not change the HTML server identifier in this slice. Done: a test enumerates normal product-string occurrences with a narrow credit/provenance allowlist; English/Chinese messages, current docs and a rendered settings fixture use the glossary; current saved presets still resolve by their unchanged IDs. This slice does not depend on native/network feasibility.
- [ ] Inventory visible strings and typed compatibility names. Done: exact replacement glossary with credits/source-notice allowlist; no protocol changes by blanket replacement.
- [ ] Add aliases and tests before canonical server-name writer. Done: legacy/new transcript recognition, old agent token reuse and no double registration.
- [ ] Update current UI/docs to Morphise terms. Done: rendered settings and help tests find no disallowed upstream branding, Credits and licence remain intact.

### Inspection and quick navigation
- [ ] Prototype selected-block owner and frame presentation without side effects. Done: actual tool/thought/checklist transitions preserve scroll/focus; per-platform feasibility recorded.
- [ ] Implement adaptive shell/find/modes in day-sized tasks after prototype. Done: every corresponding coverage row has behavioral red/green, error/cancel/focus tests and docs.

### HTML rendering
- [ ] Establish explicit session/check/policy schemas and compatibility corpus. Done: old stored pages still render and isolation tests pass.
- [ ] Implement state-preserving presentation and errors/retry/export cleanup. Done: single script-instance counter, input/filter state and timer/pending-map tests pass.
- [ ] Implement report/mock-up modes, responsive toolbar and measurement readiness. Done: width/theme/zoom/animation fixtures hit stated targets; no false checked-success on unavailable browser.
- [ ] Native fallback trial. Done: verified safe snapshot/open path or named blocked API; never claim interactive native HTML without evidence.

### Agent management and provider adapters
- [ ] Refresh host contracts, implement manual-preview/undo and optional once-only automatic titles. Done: stale/manual/conflict/crash/helper cleanup tests; no launch while off.
- [ ] Add board action refinements and provider children/update checks through verified APIs. Done: immutable target list/outcomes, Unknown facts and no auto-install; each adapter has real contract fixtures.

### Translation, media, rendering and localization
- Translation service implementation excluded; no endpoint or credential work.
- [ ] Add native media/table/editor refinements after capability gate. Done: native runs for native claims; unsupported contexts reported honestly.
- [ ] Optional conversation-renderer trial and parity review. Done: native actions/attachments documented and preserved or item falls back; default stays native.
- [ ] Keep changed settings discoverable with safe previews and accessible English labels. Remove Chinese product dictionaries and app-locale subscriptions. Done: English-only regression passes, no translation service or localization controls, user text remains untouched.

### Ship verification
- [ ] For each part: adjacent tests first failing for behavior, then fixed; run actual registered components with instrumented host/settings/RPC boundaries. Done: print exact VERIFY commands/results; import/setup failure never counted as behavioral red.
- [ ] Full regression across existing branches/loaders/tasks/reminders/pages/agents, typecheck, whitespace, desktop/compact/light/dark, native tests and independent diff review. Done: no unresolved blocking finding, and every unperformed check explicitly blocks its claim.
- [ ] Release/update/registry after implementation authorization. Done: source tag pin, running local revision, approved minimum host versions and validated PR recorded. No destructive user-data cleanup as a ship step.

## Independent check

Source reference for browser isolation: [MDN iframe reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe), read in this planning session, last-modified shown as 2026-10-01, documents sandbox tokens, opaque-origin behavior, per-frame resource cost and the fact that iframe load is not proof of successful content loading. This is unversioned browser documentation, not a guarantee for every installed app engine. Installed plugin declaration version is 0.18.2 [verified: node_modules/@getpaseo/plugin/package.json:2-3]; exact native/host claims require the readiness trials, not extrapolation from latest docs.

independent: present as a planning roadmap, 2 must-verify fixes applied not re-checked; 2 notes fixed. Review confirmed all 15 gap families covered and existing owners correctly identified. (1) Added exact SDK DocumentFrame capability to native feasibility gate; declaration is not runtime support proof. (2) Added enforceable provider-specific title-helper isolation/containment gate with negative tests; automatic titles blocked without it. (3) Narrowed ADR to one session-ownership decision; naming/network policy remain separate proposed work, not accepted by that ADR. (4) Added persisted-store recovery/loss budgets and pre-implementation approval/test gate. Rubric violations in accuracy, architecture, recovery, feasibility, quality and ADR scope/evidence addressed, applied not re-checked. No blocking finding; unresolved capabilities remain named entry gates, not delivered behavior.

Remaining implementation and delivery are authorized with localization excluded. Each gated capability still requires source-backed contracts, a bounded task and proving tests before implementation. No unavailable host feature is counted as delivered.

### Next executable slice: canonical page-tool names

Reason: new agents should receive Morphise-named tools without breaking old transcripts or recreating stored agents with duplicate servers.

- [ ] Read both canonical `morphise_pages` and legacy `chat_polish` transcript names, including bridge aliases; reject unrelated names. Owner: shared/polish/html.ts and existing html-rows parser. Unit and parser tests must fail before implementation.
- [ ] New configurations get only canonical server; legacy configurations keep their existing server name, refreshed token/address and preapprovals. A dual-name configuration is normalized to one canonical server. Owner: server/polish/pages/html-tool.ts. Preserve unrelated servers/policies and system prompt; renewal is idempotent.
- [ ] Token reuse reads whichever existing name is selected and keeps the folder-ownership check. Owner: server/polish/pages.register.ts. Tests cover stored legacy configuration and wrong-folder token.
- [ ] Document compatibility, run targeted tests/typecheck/full plugin suite, and retain historical transcript fixtures. Rollback: legacy reader and old configurations remain valid; no token/cache/path migration occurs.

Test list: canonical and legacy parser names; bridge aliases; unrelated-server rejection; fresh/legacy/canonical/dual config; unrelated policy preservation; repeated renewal; legacy token reuse and folder mismatch. All tests use local synthetic configuration and local tool server only.

### Next executable slice: detail control and manual title proposals

- [ ] Add a composer detail menu through the existing directory/reconciler and profile writer. The label follows the active layout, Custom removes only the mode override, and disabled Morphise rows disable the control. No new setting or save owner.
- [ ] Add an optional preview request to the existing title job; old callers retain explicit immediate application. New UI requests a proposal, shows it, and requires Apply. Generation never renames during preview. Keep helper cost disclosure and existing cleanup/deadline.
- [ ] Bind proposals to agent ID and original title. Apply refreshes the title and rejects a changed value. Undo refreshes and restores only when the applied proposal still matches. Serialize Morphise title mutations for an agent and reject duplicates. Existing host CLI rename has no compare-and-set contract, so unrelated concurrent host writes between refresh and rename remain an explicit limitation; no atomic conflict-prevention claim.
- [ ] Tests: preview performs no rename, apply/undo outcomes, changed original/applied title rejection, duplicate/concurrent clicks, stale jobs and helper failure/deadline. Existing manual generation contract remains compatible. Automatic generation and streamed helper output remain gated separately; a completed proposal is not labelled a streaming preview.
- [ ] Document behavior, typecheck and run affected tests. Rollback uses the old explicit title contract; proposals are memory-only and expire with existing bounded job retention or process restart.

### Next executable slice: explicit page appearance mode

- [ ] Add optional report/mockup input to render and preview tools. Report remains default and existing sources remain byte-identical. Mockup allows author styling within the sandbox, not app styling.
- [ ] Persist mockup mode using a versioned source-prefix marker so stored pages, bookmarks, checker, inline frames and HTML exports share one appearance identity without a parallel metadata store. Only an exact leading marker opts into mockup. Existing hash IDs remain unchanged for report pages.
- [ ] Move kit appearance defaults into the overridable base layer only for mockups; retain report restrictions. Keep source-size, script-syntax, image-folder, viewport-height, sandbox and content-security restrictions unchanged. Reject unsupported mode values.
- [ ] Prove report compatibility, explicit mockup authored styling, unchanged security policy, saved/inline mode agreement and invalid-mode rejection with tests. Rollback: existing pages continue as report; newer mockup pages require this version to preserve their appearance.

### Next executable slice: block inspection presentation

- [ ] Reuse the mounted Details panel for expanded presentation on web using the existing page-presentation boundary. No cloned contents/file reads. Native keeps the host panel presentation until its own capability trial passes.
- [ ] Add rendered Markdown for content blocks, keep raw line-numbered diff/output default, explicit raw/render toggle only for content; Copy always copies original text. Follow-tail stays off until requested and scrolls only on updates while active.
- [ ] Keep scroll position through raw full-screen expansion; preserve wrap, selected block and history. Tests exercise compact and wide rendered controls, close/focus return and no duplicate content. No claim of arbitrary unloaded-timeline navigation.
- [ ] Reuse existing hover preview shell for pointer resize where supported. Touch preview requires a separate native event trial, not a web hover assertion.

## Changes made

Released 0.96.0: Morphise visible terminology, one-frame HTML full screen with retained footprint/focus and read-error retry, finite width validation, export cleanup, local loaded-text find, read-time conversation presets and visited-block history/wrap.

Released 0.97.0: English-only interface, canonical Morphise page-tool writer plus historical reader/token reuse, composer detail menu, manual title proposal/apply/undo and thinking option, explicit report/mockup source mode, expanded/raw/Markdown/follow-tail inspector, resizable pointer previews and long-press preview sheet, board restore/reviewed loaded-descendant Stop, manual Claude/Codex npm-version check, macOS editor targets and bounded wheel/button image zoom. Native-device behavior remains unverified.

### Executable media inspection slice

- [ ] Table image copying: text-only canvas rendering of selected rows/columns with selected-column headers. Whole-table option uses the same renderer. Bound rows, columns, text and canvas pixels before allocation; refuse over-limit content rather than truncate silently. No HTML capture, remote resources or external dependency. Capability-based image clipboard with visible unsupported/denied/export errors. Existing Markdown copy and Add remain unchanged.
- [ ] Image gestures: one view-state owner for scale/translation. Wheel zoom stays anchored at the pointer; drag pans; touch pinch uses two tracked points; release/cancel/unmount clears gestures. Reset and image switch restore the fitted state. Keep ordinary click zoom and keyboard navigation. No native-device claim from web tests.
- [ ] Proving tests: selection/header ordering, empty/invalid/over-limit inputs, PNG rendering and clipboard denial; anchor invariance, finite scale bounds, drag/pinch/cancel/reset through actual registered listeners. Verify existing HTML, loader, inspector and English-only tests. Rollback disables only the added media controls; no stored data migration.

Current remaining work is defined by the status matrix below, replacing older pending lists from the original baseline. Translation service and whole-product localization are removed from scope; English-only product messages replace the earlier preservation decision.

### Current media slice verification and capability limits

Implemented locally: bounded text-only table PNG clipboard export; pointer-anchored wheel zoom, drag and two-pointer browser pinch; recorded question transcript pagination/raw/result; versioned per-source HTML session checking; document-ready/script-error/15-second-unconfirmed status; board details width controls; movable/resizable pointer previews; native source-only HTML fallback. Document ready means DOMContentLoaded, not all remote resources ready and not a successful layout check. These are not all roadmap rows.

Independent media review: fixed actual-size anchor ownership by keeping the image layout origin at the viewport center; fixed rendered/calculated board-width disagreement with one effective width; reset/image/mode identity now tears down active gestures; native stored-source results match both ID and RPC owner. Applied, not independently rechecked. Actual large-image viewer test verifies off-center zoom anchoring and Reset during active drag; native fallback presentation test verifies script non-execution, Copy and delayed RPC-owner replacement. No native-device runtime claim. Table PNG helper and live menu tests verify PNG bytes, selected headers, bounds and denial. Recorded questions tested through rendered navigation/raw/result controls. Initial selector test failed for missing function, not counted as behavioral red; several new tests passed first and are not claimed red-before-green.

Focused readiness review corrections: logical page ownership now includes agent, page ID and RPC capabilities as well as source. Same-HTML agent replacement resets form/session in actual component regression; full-screen does not. Preview drag uses initiating pointer identity/capture and clears on lost capture or no pressed buttons. Source-owner/runtime envelope facts are not authentication against scripts inside that same page. Error status is sticky within a session; document-ready is not resource or layout-check success. Applied, not independently rechecked.

Host gates rechecked against installed plugin SDK 0.18.2: public PaseoAgentHandle exposes no provider-native subagent list/history or host Mark as read method (node_modules/@getpaseo/client/dist/index.d.ts:326-409). Timeline renderer props expose plugin item data, agent ID and timestamp, but no native Fork/rewind action handle (node_modules/@getpaseo/plugin/dist/client/contracts.d.ts:262-283). Optional full reply replacement remains blocked on demonstrated preservation of those actions, not enabled by dropping them. Native DocumentFrame accepts file URLs only and disables JavaScript (paseo/packages/app/src/file-panels/document-frame/index.tsx:28-62); source inspection is the supported fallback here.

Automatic helper generation remains gated: Claude has deny-list and sandbox options, but no negative runtime trial proving denial of all native and host MCP tools was performed; empty-folder placement is not containment proof. No automatic title setting is offered as working. Native table/gesture integration needs device-run evidence and public host hooks for native Markdown cell selection. Cross-platform editors and additional provider cards remain unimplemented rather than inferred unavailable.

### Executable manual-title streaming slice

- [ ] New manual preview callers request streaming explicitly; existing immediate/preview callers retain their contracts. Create an idle helper, subscribe and await ready before send; stream only assistant text, bounded to the existing title length in the status response. No new automatic helper launch.
- [ ] Running status adds optional draft text. UI labels it provisional and does not expose Apply until completion. Final provider result remains authoritative; generation failure clears provisional state and does not rename.
- [ ] Release observation on completion/error/deadline. A failed subscription aborts this helper attempt visibly, not silently falling back to an unobserved stream. Tests cover subscription-before-send, partial status, final result and cleanup/failure. Run title UI and full plugin suite before delivery.

Streaming source check: public SDK timeline docs specify assistant pieces; inspected Claude delta emission (paseo/packages/server/src/server/agent/providers/claude/agent.ts:1412-1419), Codex delta emission (codex-app-server-agent.ts:6393-6419) and OpenCode translator delta tests (opencode/event-translator.test.ts:399-409) agree. Final result stays authoritative. Reconnect/replacement/errors after send fail observation; setup and generation waits race the job deadline and release observers. Archive confirmation has a 15-second limit; unconfirmed archive fails the job and retains worker files instead of deleting under a possibly live helper. Existing startup-create timeout cleanup remains separate. No live provider/title run or automatic title isolation test performed.

Provider update extension: add OpenCode via fixed npm opencode-ai stable metadata and host-verified --version probe. Copilot latest metadata exists, but the inspected documented version command also checks updates; version-only local behavior not yet established, so no Copilot probe added. Manual checks only, no installs or scheduled network requests.

### Executable self-contained HTML policy slice

- [ ] New tool publications/previews use a versioned self-contained resource policy. Keep existing unmarked stored/transcript sources on their original legacy policy; do not rewrite stored files. An output policy line lets transcript reconstruction use exactly the stored source policy, independent of plugin version.
- [ ] New policy disallows remote script/style/font loads, connections and form submission; bundled inline helpers and data images/fonts remain. No model-controlled opt-out or silent service fallback. Legacy policy remains visibly labelled; explicit per-origin external reopening is a later, separate capability, not an unrestricted new tool argument.
- [ ] Source prefix composes with mockup marker, keeps one identity through checker/inline/bookmark/export. Test new/legacy prefix parsing, report/mockup composition, storage and transcript agreement, first policy precedence and real-browser network rejection. No claims of complete offline isolation against intentional top-level navigation; this controls subresources and network APIs, not explicit external links.

Policy slice verification: prefix/mockup composition and stored/transcript agreement pass; real Chromium rejects external script/style/font/fetch attempts before routed network delivery, even with an authored permissive CSP, while inline helpers execute. Historical unmarked source still selects legacy policy. Conversation and bookmark toolbars disclose policy from loaded source. Independent source review found missing bookmark disclosure, corrected; authored-CSP precedence regression added. Full suite before these final two corrections: 1,650 passed, 24 skipped; final proving run required below. No native or comprehensive navigation-isolation claim.

### Executable editor targeting slice

- [ ] Discover allowlisted code/zed executables on Unix daemon PATH; fixed bundled macOS VS Code CLI preferred for line navigation, ordinary macOS application opening retained. Windows direct Zed executable only when discoverable; do not introduce cmd.exe or execute .cmd/.bat wrappers. Unknown targets remain unavailable.
- [ ] UI accepts an optional validated 1-based line number. Use direct argument arrays for CLI navigation and truthful request-sent acknowledgment. Existing executable/script reveal-only rule remains.
- [ ] Test discovery precedence/absence, ordinary and line-specific argument construction, Windows restrictions, handler safety/failure, and UI line validation. Actual cross-platform editor display is unverified without those platforms; do not claim document delivery from process exit alone. Rollback: existing macOS open/reveal actions and no settings migration.

Editor regression found and fixed missing PopoverHost at Details ownership boundary: choosing an editor previously threw while mounting its selector. Actual compact panel test now covers discovery, invalid line with no RPC and valid line 42 request, in addition to history/remount/expansion. Typecheck and targeted tests pass. Unix fixed CLI discovery/Windows VS Code wrapper refusal covered synthetically. No real Linux/Windows GUI trial or macOS editor display confirmation is claimed.

Independent editor review corrections: popup host moved inside the same expanded container as focus containment, not around the whole panel. Actual expanded-panel test discovers two editors, opens the selector and chooses Zed, then sends line 42. Correcting invalid line clears the previous validation error before a valid request. Source review of discovery/argument-array boundaries found no additional defect. Applied, not independently rechecked. Windows Zed direct executable and ignored relative PATH entries have synthetic discovery coverage.

### Executable page layout-status slice

- [ ] Add backward-compatible output metadata for published layout status: passed, unavailable or bypassed. Failed pages remain rejected tool calls, not published successful pages. Historical calls without metadata stay Unknown.
- [ ] Reconstruct status in existing typed HTML row and show it separately from document readiness/resource policy. Never infer Passed from missing errors, source validity or iframe load. Preview wording says source-only when runtime checker cannot run.
- [ ] Test output/parser agreement for unavailable/bypassed/passed and historical unknown; actual component label plus existing script/read/full-screen regressions. Bookmarks without saved check metadata stay honestly unlabelled/unknown rather than inferred Passed. No change to sandbox or force permission semantics.

Check-status review follow-ups: exact full-line status accepted only from supported string/output/text-content envelopes, never arbitrary diagnostic properties. Duplicate or malformed markers produce Unknown. A controlled checker result runs through the actual publication handler and row parser to prove Passed; checker problems remain rejected. Actual component displays Unavailable; historical calls remain Unknown. Source-only preview test corrected from its earlier misleading universal-success assertion. Targeted tests/typecheck pass; full release run required.

### Executable optional daily provider checks

- [ ] Add separate host setting, default false; setting mount/search/preview never starts networking unless already enabled. Only existing fixed Claude/Codex/OpenCode metadata endpoints; never install. Read invalid settings as disabled, report storage/operation failures.
- [ ] Persist admission timestamp before outbound work using atomic replacement. Recheck enable before network. At most one in-flight scheduled operation, and no second admitted attempt within 24 hours, including restart. Failure or crash may consume an attempt; no automatic retry masking errors. Hourly due check only while plugin is running; remove interval/subscription on stop.
- [ ] Store only attempt time and latest result in local plugin cache, no transcripts/credentials. Corrupt or failed state storage blocks scheduled requests. Manual Check remains explicit and separate.
- [ ] Tests cover off, enable/due, concurrent ticks, restart, persistence failure, disable before send and interrupted requests; native and live registry execution not required for the synthetic scheduler. Existing provider request-boundary tests remain. Document limits: disabling cannot recall an already-sent bounded request; missed days do not catch up in a burst.

Daily-check review correction: authorization is evaluated again immediately before each registry fetch, after version-command completion, so disabling/stopping during discovery prevents unsent requests. Held-callback regression proves zero fetches after revocation. Settings surface shows hook saveError rather than misclassifying every failure as conflict. Default-off registration/timer/subscription teardown, concurrent/restart/day admission, failed persistence/no request, failed request/no daily retry and real temporary-cache result read pass. Rendered isolated preference mounts off without saves, explicit toggle requests enable, real storage error displayed. State reads/writes capped at 512 KiB. Actual installed setting remains off; no scheduled live request trial. Applied review fixes not independently rechecked.

### Executable provider summary slice

- [ ] Read known hub/github tool calls only, never infer authority from user/reply text. Hub summaries require explicit bounded jobs/peers/receipts arrays and known scalar fields; GitHub summaries require explicit operation/repository/subject fields or the host's verified plain-text GitHub tool label.
- [ ] Read-only summary with raw input and raw result always accessible. Unknown/malformed/over-limit shapes retain generic IO/text; never synthesize approval, send, cancel or update buttons. No new network/tool invocation from rendering.
- [ ] Tests through actual row model for known and unknown names, missing/invalid/max/over-limit records, raw retention. Rendered summary/raw switch tested. Source reference payload facts: pinned Better Paseo hub-details.ts and github-request.ts; host OMP tool-call-mapper.test.ts:269-280 confirms GitHub plain-text status representation. Implement a smaller independent adapter, not a transplant of upstream action owners.

Provider-summary review corrections: present-but-invalid recognized fields reject the summary even when a sibling is valid; mixed invalid/over-limit regression cases pass. Accept summaries only when full serialized input/result fits the existing 40,000-character/1,000-line bound without trim loss; otherwise keep existing generic fallback, not a falsely labelled complete raw summary. Rendered raw-toggle test exposes preserved input/result and no actionable payload controls. Typecheck/targeted tests pass; final full-suite evidence follows release. No claim of exhaustive provider payload parity or trusted system-envelope interpretation.

Browser-enabled verification uncovered legacy harness defects: direct Chrome dump returned no completion title, the fixture reset Date.now behind the reader's cached timestamp, and a fixed 50ms wait sampled opacity mid-transition. Use the explicitly supplied Playwright runtime to await completion (direct-Chrome path retains diagnostics), initialize fake time from the current clock, and await the exact open/full-opacity state with a bounded frame loop. Existing behavioral assertions are unchanged. Targeted legacy restyle run passes, as does the 12-case report-layout matrix; full browser-enabled run follows.

## Open questions

No routine delivery question. Unsupported host/native features remain gated on their stated contracts or runtime evidence. An unperformed prerequisite is not a delivered capability. No request to add a translation destination remains.

## Current capability status

| Family | Verified delivered | Still incomplete / prerequisite | Evidence owner |
| --- | --- | --- | --- |
| Product language | English-only messages, no locale following, preserved licences/credits | None for confirmed language scope | client/polish/english-only.test.ts; shared/product-terminology.test.ts |
| Timeline find/modes | Split-pane loaded-text find; native find preserved; read-time presets and composer menu | No hidden transcript scan or unloaded-history search claimed | timeline-find.browser.test.ts; timeline-mode-button.test.ts |
| Details | Visited-block history, per-block wrap/Markdown and raw/rendered vertical reading positions, expanded web presentation, opt-in follow-tail; editor popup composition fixed | Arbitrary timeline navigation, text-selection restore, stable live checklist/fence identity, native runtime verification | details-panel.browser.test.ts; block-history.test.ts |
| Previews | Web movable/resizable shell; touch long-press sheet code | Native device gestures, maximize/live checklist behaviors not fully verified | preview-drag.test.ts; hover-previews.test.ts |
| Titles | Manual streamed proposal, model/thinking settings, Apply/Undo/current-value checks, bounded observation/cleanup | Automatic canonical-first-turn admission and runtime-proven native/MCP tool denial; no automatic launch enabled | server/titles.test.ts; title-button.browser.test.ts |
| Provider children | Existing host-agent child relations | Public plugin SDK lacks provider-native list/history; no private bridge imported; Codex child fact backfill not implemented | installed SDK index.d.ts:326-409 |
| Provider updates | Claude/Codex/OpenCode manual and opt-in daily checks; persisted admission/result, consent recheck, no installs | Other provider/version-only contracts and custom executable mapping; no unsupported source called Current | provider-updates.test.ts; provider-check-schedule.test.ts; provider-check-registration.test.ts |
| Tables | Web cell/Markdown selection plus bounded selected/whole text-only PNG | Native Markdown cell-selection extension/device evidence; no embedded-image screenshot parity | tables.browser.test.ts; table-image.browser.test.ts |
| Images | Web wheel/pointer anchor, drag/pinch, Reset/interruption cleanup | Native pinch/swipe-dismiss; optional broader decoder formats need separate checks | lightbox.browser.test.ts; image-gestures.browser.test.ts |
| Editors | Allowlisted Unix CLI/direct Windows Zed discovery, validated file/line request, reveal-only executable/scripts | Actual macOS/Linux/Windows document/line display confirmation and additional editor adapters | editor-targets.test.ts; details-panel.browser.test.ts |
| Specialized cards | Read-only paginated question transcripts | Provider summary slice under verification; tagged user/system envelopes deliberately not trusted; additional payload coverage remains | model.test.ts; question-transcript.browser.test.ts |
| Reply/prompt renderer | Native default preserved, existing typography settings retained | Fork/rewind/attachment action parity not exposed by renderer props; optional replacement not enabled | installed plugin contracts.d.ts:262-283 |
| Board | Archive restore, captured loaded-descendant Stop with outcomes, adjustable details width, device Clear | Host Mark as read absent from public SDK; no promise unloaded/provider-native children are stopped | agents-board/actions.test.ts; board.tsx |
| HTML continuity/recovery | One mounted full-screen frame, owner/source session, read retry/missing/error, script-error/readiness status, finite sizing | Replaced-page lifecycle/state restoration and exhaustive virtualization/performance budgets remain | html-item.browser.test.ts; frame.test.ts |
| HTML appearance/policy | Report/mockup, self-contained new publications, labelled legacy, shared check/export source | Explicit origin-scoped external opt-in not offered; legacy permissions intentionally retained; no navigation-proof offline claim | page-policy.browser.test.ts; page.test.ts |
| HTML checks/exports | Passed/unavailable/bypassed/Unknown, source-only wording, bounded SVG requests and stale-session rejection | PNG screenshot export/runtime viewport-theme identity and exhaustive export consistency remain | check-status.test.ts; html-rows.test.ts; frame.test.ts |
| Native HTML | Non-executing source inspection/copy/retry with request-owner fence | Interactive native frame unavailable through inspected DocumentFrame; screenshot/reachable remote-open path not implemented | native-source.browser.test.ts; host DocumentFrame JavaScript disabled |
| Verification | Full plugin suites after functional slices; actual synthetic browser components; 12-case report layout matrix | Native-device runs, real provider containment, real editor displays and stated performance corpus remain unperformed | final logs under session temporary directory; individual tests above |

No full-parity completion: every incomplete item above remains active. Public API gaps require host capability work, while runtime evidence and unimplemented features must not be relabelled API gaps.


## Implementation checkpoint: local conversation foundation

- Done and targeted-tested: Morphise message dictionaries/help/theme display name; Credits/NOTICE retained. Terminology regression observed red then green.
- Done and targeted-tested: HTML one-frame full-screen input/counter continuity, viewport fill, inline footprint, keyboard Escape/focus return, read error/retry, out-of-order page response isolation. Actual component regression observed duplicate-frame failure before fix. Server read regression observed swallowed filesystem failure before fix; only ENOENT means missing now.
- Done and targeted-tested: finite nonnegative reported width; export pending requests cleared/settled; source/agent/RPC identity on inlined image results. No sandbox/network relaxation.
- Done and targeted-tested: Ctrl/Cmd+Shift+F local loaded-text search with split-pane selection, formatted-span matching, next/previous and focus cleanup. Native find unchanged. This differs from intercepting native Ctrl/Cmd+F deliberately to preserve host unloaded-history find.
- Done and targeted-tested: read-time Simple/Standard/Detailed/Custom presets, existing granular preferences untouched. Setting is additive under tolerant polish namespace. Command Center and Chat settings wired; composer quick pill not yet implemented.
- Done and targeted-tested: bounded visited-block history and wrap in existing Details panel. Not full arbitrary timeline previous/next, adaptive drawer or resizable inspector. No parity claim for those pending behaviors.
- Host source capability finding: DocumentFrame native implementation accepts file URLs and disables JavaScript (paseo/packages/app/src/file-panels/document-frame/index.tsx:39-62). It does not establish an interactive native HTML path. Matching packaged-host verification still required before release of a native feature.
- Historical checkpoint only; current delivery and incomplete items are recorded in Current capability status above.
- Process gaps: local find/history integration tests passed initially rather than being observed red; no claim they met red-before-green. Core terminology, duplicate-frame, invalid-width, preset and swallowed-file-error regressions were observed failing before fixes. Initial HTML test compile error was corrected and not counted as behavioral red.


## Verified local-batch delivery candidate 0.96.0

Latest verification after review fixes and loader correction: npm run typecheck PASS; git diff --check PASS; full Morphise suite with explicit MORPHISE_UI_RUNTIME and PLAYWRIGHT_MODULE: 224 files passed, 3 skipped; 1,609 tests passed, 24 skipped; 26.77 seconds. No host repository source changed. No native interactive feature released. No new runtime dependency or host minimum.

Review fixes: preset-owned granular edits leave Custom overlay through shared edit boundary and direct field setters; Details external opens consumed once across remount, with per-client selection ownership and per-workspace bounded history; file result paths checked before display; actual page fixture covers inline footprint, one frame, keyboard return, compact/wide frame bounds, stale reordered loads, settings-preview RPC exclusion and iframe Tab escape guard. SVG exports settle/clear timers. Error recovery now propagates non-ENOENT filesystem failures. Applied, not re-checked by independent reader; targeted regressions pass.

Loader steering: Center dot ring now has full dim track and bright rotating arc around a filled center. The live installer test failed on transparent track before correction and passes after. White remains selectable independently of Restyle.

This earlier release was partial. Current delivery and incomplete items are recorded in Current capability status above. Native host DocumentFrame disables scripts, so its existence is not evidence of interactive page support. No full completion is claimed.
