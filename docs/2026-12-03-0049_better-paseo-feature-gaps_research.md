# Better Paseo feature gaps and Branch Plus integration scope

- Date: 2026-12-03 00:49
- Status: presented
- Mode: find out
- Repos: morphise; read-only downloaded published sources for Better Paseo and Branch Plus.
- Question: Which published Better Paseo features are missing or partial in Morphise, and what does integrating Branch Plus require?
- Constraints: no plugin installation, code execution from downloaded sources, live Git deletion, or implementation of Better Paseo gaps.
- Answered when: source-backed missing/partial/already-covered classification and Branch Plus scope are available.
- Decision it feeds: feature prioritization and a separate Branch Plus implementation plan. Out of scope: runtime quality benchmarks and unrequested Better Paseo implementation.

## Research: What remains missing from Morphise?

- Bottom line: Better Paseo's main remaining advantages are translation, richer timeline inspection/navigation, automatic title optimization, provider-native subagent visibility, provider update checking and selected native-mobile interactions. The agent board, manual titles, hover previews, table copying and stats are not entirely missing. Confidence: high for source presence, moderate for absence based on scoped source searches; no live product comparison.
- Where we are: published Better Paseo e1c0c35e729361fcd5d5bb125831808f4296f0ac versus local Morphise 0.94.0 at 662372a761532b4810e6082632e7d60e3b3d5b40.
- Need from M: nothing to use the comparison. Branch Plus requested separately; its destructive feature requires implementation safeguards, not any real branch deletion during development.

### What I found

References beginning B refer to the pinned Better Paseo source root `/private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/better-paseo-e1c0c35-source/`. M paths are relative to this repository. Source presence is verified; an absent feature is inferred from listed implementation boundaries and searches, not a mathematical proof that no equivalent exists anywhere.

| Capability | Better Paseo | Morphise today | Classification and consequence | Evidence |
| --- | --- | --- | --- | --- |
| Content translation | Selected text, replies/thoughts, table selections and detail sections; public services or OpenAI-compatible endpoint | Interface-string translation only; no content-translation contracts/settings found | Missing: cannot translate conversation content through Morphise | [verified, strong, primary: B shared/timeline-translation.ts:38-85; B client/translation/settings.tsx:50-76; B client/live-renderers.tsx:600-624; B client/components/markdown/render/table-copy-menu.tsx:63-73; M client/polish/i18n.ts:11-35; inferred, moderate: shared/server translation searches] |
| Unified block details | Adaptive drawer/floating/side panel; previous/next block, full-screen, wrap/render, follow-tail and keyboard controls | Workspace Details tab shows one selected body/file with line numbers and copy | Partial: basic details exist, inspection/navigation workflow does not | [verified, strong, primary: B README.md:651-700; M client/details-panel.tsx:10-24,62-94] |
| Movable/resizable previews and native touch preview | Floating previews can move/resize/maximize; touch long-press alternative, live checklist window, maximized raw/Markdown fence viewer | Web-hover-only preview and ordinary details tab; no touch hover preview | Partial: do not count hover preview itself missing | [verified, strong, primary: B README.md:533-539,593-602; M client/polish/rows/hover-preview.tsx:1-24,29-38] |
| Timeline find | Plugin-aware Cmd/Ctrl+F searches loaded rendered cards and question transcripts | Agent-board conversation search exists; no equivalent loaded-timeline find installer found | Missing plugin-owned equivalent; host's own search remains separate | [verified, strong, primary: B index.client.tsx:71-72; B client/components/chat-find.ts:5-12; M client/agents-board/board.tsx:152-184; inferred, moderate: client/polish/web search and root registration] |
| Simple / Standard / Detailed steps | Composer pill and slash command switch a shared timeline level | Many granular folding/hide/merge controls and Command Center toggles | Partial: missing unified quick preset control, not missing folding | [verified, strong, primary: B client/timeline-level-control.ts:41-52,105-146; M client/forms/tabs.tsx:620-837; M client/polish/rows/register.ts:84-96] |
| Automatic first-message title optimization | Optional first-message generation, streamed manual result, preview/apply and undo contracts, thinking/model controls | Explicit manual Generate a title with provider/model/prompt; polled running/done/failed job | Partial: automatic optimization, streaming/preview/undo and thinking control missing | [verified, strong, primary: B shared/title-generation.ts:10-42; B server/tasks/title-generation.ts:284-308; M shared/agent-titles.ts:14-35; M server/titles.ts:94-151] |
| Provider-managed child agents | Read-only cards for provider-native subagents; missing Codex child model/effort can be queried from its thread | Board builds from host agent entries and parent IDs; no provider-native child synthesis/thread-reader found | Partial: ordinary host subagents exist; extra provider-native coverage/backfill missing | [verified, strong, primary: B README.md:762-766; B server/tasks/codex-subagent-facts.ts:6-16,54-71; M client/agents-board/data.ts:19-68; M shared/agents-board.ts:121-154; inferred, moderate: no app-server/thread-reader source matches] |
| Agent/provider executable update checks | Settings checks installed/latest provider versions and suggests update commands | Morphise self-update exists; CLI-update status item is unsupported placeholder | Missing provider update checker, not missing Morphise update | [verified, strong, primary: B shared/agent-updates.ts:4-18; B client/agent-updates.ts; M client/forms/polish-tabs.tsx:UpdateSection; M client/status-bar.tsx:133] |
| Native table selection and table image copying | Native double-tap/range table selection; web/desktop Copy as image | Markdown copying/cell selection adapter explicitly web/desktop; no table image writer found | Partial: image-copy and native selection missing | [verified, strong, primary: B README.md:540-552; B client/components/markdown/render/table-copy-menu.tsx:40-73; M client/polish/web/tables.ts:1-15; inferred, moderate: no table image-copy source matches] |
| Image-viewer gestures | Continuous 0.25x-8x zoom, wheel/pinch, drag pan/swipe dismiss; more file formats | Existing image viewer has fit/zoom toggle and image navigation; supported read formats narrower | Partial, not missing image viewer | [verified, strong, primary: B README.md:572-588; M client/polish/media/views.tsx:105-198; M server/polish/media/image.ts] |
| Open files in chosen editor | Configurable discovered editor/default app targets | Open file shows contents in Details; Show in Finder reveals path | Partial: external editor targeting missing | [verified, strong, primary: B shared/file-open-apps.ts:6-25; B server/editor-target.ts:31-83; M server/files.ts:47-65; M client/details-panel.tsx:10-24] |
| Typed provider-specific timeline cards | Structured question transcripts; Oh My Pi hub/GitHub tools and tagged system-message cards | Generic tool/notice renderers and normal host/subagent behavior | Missing specialized renderings; generic display still exists | [verified, strong, primary: B README.md:216-242,628-638; B client/tools/detail.ts:83-104; M client/polish/rows/register.ts:71-80; M shared/chat-view.ts:toolSummary] |
| Full reply/prompt ownership and typography | Plugin Markdown renderer, optional prompt bubble, reply turn-detail footer; custom monospace/Inter choices and mobile inline-code color | Deliberately retains Paseo prompts/replies, CSS reading styles on web, granular row/code sizes | Partial by design; replacing host replies trades away host-owned footer/Fork/rewind behavior | [verified, strong, primary: B index.client.tsx:188-266; B shared/preferences-settings.ts:120-172; M client/polish/rows/register.ts:1-6; M OVERVIEW.md:44-45] |
| Board action/detail refinements | Unarchive on archived card; parent-and-children Stop; host attention Mark as read; resizable/adaptive detail forms | Open/Stop/Archive/Allow/Deny and device-only Clear; fixed side details or replacement layout | Partial: narrower action and responsive behavior | [verified, strong, primary: B README.md:738-753,819-836; M client/agents-board/card.tsx:32-43; M client/agents-board/board.tsx:71-73,351-389] |
| Whole-plugin English/Chinese choice | Explicit Follow Paseo/English/Chinese covering board/settings/timeline words | Ported polish strings follow locale; board and many settings labels are literal English | Partial localization, not no localization | [verified, strong, primary: B shared/preferences-settings.ts:43,172; M client/polish/i18n.ts:11-35; M client/agents-board/board.tsx:62-68; M client/forms/tabs.tsx] |

### Already covered, not missing

- Agent list/board, five status lanes, configurable 16 fields and density, done windows, nine sorts and permissions. Better Paseo calls the agent board Tasks; Morphise calls it Agents. Morphise's separate local Tasks board is a different feature. [verified, strong, primary: B shared/tasks-settings.ts:19-57; M shared/agents-board.ts:13-80; M client/agents-board/board.tsx:56-73,377-389]
- Manual model-generated titles, first/last conversation details, session stats, compact tool/thought rows, syntax colors, word-level diffs, hover delay/wrap/line numbers/shading, and web Markdown table copy/cell selection already have equivalents. Equivalence here is at feature-family level, not pixel or behavioral parity. [verified, strong, primary: M server/titles.ts:94-151; M client/agents-board/details.tsx; M client/polish/rows/tool-row.tsx:1-21; M client/polish/web/tables.ts:1-15; M OVERVIEW.md:37-47]
- Do not count the disabled Agent translation choice as working Better Paseo capability: supported modes are only free/openai; the UI says Agent unavailable. [verified, strong, primary: B shared/timeline-translation.ts:41-47; B client/translation/settings.tsx:57-64]
- Documentation is not uniformly current: Better Paseo README describes a 24h default, while its current settings schema uses 7d. Use executable settings/contracts over screenshots/old prose. [verified, strong, primary: B README.md:709,931; B shared/tasks-settings.ts:165,182]

### Branch Plus scope

Published Branch Plus v0.1.0 is pinned to 21e71efb6b138d0514bb9c11cd74f5acdc495b65. Source root P: `/private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/branch-plus-21e71ef-source/`.

| Feature | Branch Plus | Morphise | Integration requirement |
| --- | --- | --- | --- |
| Remote base default | Remember remote pick per project, otherwise origin/main; manual pick wins; skip non-worktrees/PR bases/non-Git; missing refs preserve host default where needed | New-workspace presets set isolation/metadata only | New independent settings and New workspace contribution; preserve explicit user picks and host/project isolation |
| Manage remembered bases | Reset one/selected/all with confirmation | No equivalent found | Settings page, search entry, command and safe reset |
| Local cleanup | Lists upstream-gone/local-only, merge/ahead, worktree locks, commit/date; nothing preselected; explicit confirmation; local force delete | No equivalent found | Read/list plus separately confirmed delete with strict validation and recheck per branch; no live deletion for testing |

[verified, strong, primary: P index.client.tsx:7-37; P client/apply-default-base.tsx:8-21,55-125; P server/cleanup.ts:14-85; M client/sections.tsx:585-590]

Deletion is not routine cleanup: it can discard unpushed commits and make archived workspaces unrestorable. Never auto-select, auto-delete or delete remote branches. Tests use disposable synthetic repositories. Upstream catches some read failures as empty results and checks candidates once per batch; adaptation should report errors and recheck each branch immediately before deletion. Git's worktree protection is not a substitute for explicit server ownership/selection checks. [verified, strong, primary: P server/cleanup.ts:23-25,50-57,69-80; Branch Plus listing limits]

### Recommendation

Unranked additive shortlist for Better Paseo: content translation, richer block inspection, provider-native subagent visibility and title improvements. Translation changes data handling: selected conversation text goes to public services or the configured endpoint, and automatic service fallback can disclose it to multiple services. Free endpoints are unofficial and have no reliability guarantee; privacy/reliability acceptance is required before prioritizing that feature. Do not replace the existing agent board or host reply renderer merely to copy naming/styles. These are prioritization suggestions, not an implementation commitment or cost estimate. Branch Plus is the explicitly requested implementation scope and should get its own plan. [inferred, moderate: comparison above]

### Confidence and gaps

| Claim | Strength / tier | Limit |
| --- | --- | --- |
| Published versions | Strong / primary registry + local Git | Main branches may differ; deliberately excluded |
| Better Paseo implementation presence | Strong / pinned source | No runtime test; not a quality/performance endorsement |
| Morphise missing or partial features | Moderate / source boundaries + broad searches | Absence is inferred; host may separately supply related features |
| Native gesture behavior | Moderate / upstream docs/source inventory | Not exercised on devices |
| Branch Plus safety adaptation | Strong factual source; proposed implementation shape | No code changed or real branch deleted |

### Sources

1. [Better Paseo published listing](https://paseo.sh/plugins/roundreddot/better-paseo), observed 2026-12-03.
2. [Better Paseo registry pin](https://raw.githubusercontent.com/getpaseo/plugins/main/plugins/roundreddot/better-paseo.json), reviewedAt 2026-12-01.
3. [Pinned Better Paseo source](https://github.com/RoundRedDot/better-paseo/tree/e1c0c35e729361fcd5d5bb125831808f4296f0ac), code and README paths cited above.
4. Morphise local source at 662372a761532b4810e6082632e7d60e3b3d5b40, version 0.94.0, cited paths above.
5. [Branch Plus published listing](https://paseo.sh/plugins/finly/branch-plus), observed 2026-12-03.
6. [Branch Plus registry pin](https://raw.githubusercontent.com/getpaseo/plugins/main/plugins/finly/branch-plus.json), reviewedAt 2026-12-01.
7. [Pinned Branch Plus source](https://github.com/finly/paseo-branch-plus/tree/21e71efb6b138d0514bb9c11cd74f5acdc495b65).

## Method

20-minute search budget, extended to include the added Branch Plus scope. Sources: listings/registry provide publication identity; pinned source confirms behavior; local contracts, registration, renderers and action owners cross-check equivalents. At least five primary source artifacts used; these represent three controlled product/source chains, not seven independent endorsements. No performance or operational success-rate claims.

Known: Morphise version/source, published pins, existing board/manual title/details/hover/table ownership. Unknown initially: translation, adaptive panels, automatic titles, provider-native subagents and remembered bases. Resolved by reading settings/contracts/registrations and targeted searches.

Search terms: translation/translate, app-server/codexSubagent, afterFirstReply/titleUndo, agentUpdates, blockDetails, Copy as image/ClipboardItem, setBaseRef/addNewWorkspaceItem, unarchive, timeline-level. Search excludes node_modules and historical docs for negative capability conclusions. Downloaded source is inspected as data only, not installed or executed. No app code, saved settings or production system changed. Only this research record is added.

## Independent check

independent: present as is, 1 applied not re-checked. No blocking contradiction found. Must-verify reproducibility fixed with the exact search program and results below. Citation note fixed to current Status bar line and translation action locations. Priority note fixed by making the shortlist unranked and documenting translation disclosure/reliability tradeoffs. Rubric: question/method/source quality/coverage/evidence/analysis/codebase fit/uncertainty pass; traceability/recommendation/reproducibility fixes applied, not re-checked.

### Reproducible negative-search evidence

Run from the Morphise root at commit 662372a761532b4810e6082632e7d60e3b3d5b40. Read-only Python search over client/server/shared .ts/.tsx excluding test files; no docs or node_modules. Literal results: content_translation 0; provider_subagents 0; provider_updates 0. Broad title_automation pattern returned 16 incidental matches (auto-fix registrations, autoFocus, general agent thinking fields), none title automation; explicit manual-title contracts and implementation were separately read.

```python
from pathlib import Path
import re
root = Path('.')
patterns = {
 'content_translation': r'timeline.translation|translationEndpoint|translateWithFreeService|onTranslate|translationTest',
 'title_automation': r'afterFirstReply|titleUndo|thinkingOptionId|auto.*[Tt]itle',
 'provider_subagents': r'app-server|codexSubagent|thread/read|providerSubagent',
 'provider_updates': r'agentUpdates|settings.agent-updates|latestVersion|checkAgentUpdates',
}
for name, pattern in patterns.items():
 hits = []
 for folder in ['client', 'server', 'shared']:
  for path in (root / folder).rglob('*'):
   if path.suffix not in ['.ts', '.tsx'] or '.test.' in path.name: continue
   for number, line in enumerate(path.read_text().splitlines(), 1):
    if re.search(pattern, line): hits.append((str(path), number, line))
 print(name, len(hits), hits)
```

These searches support inferred absence only; different naming could evade a pattern. They supplement actual feature-owner inspection rather than replacing it.
