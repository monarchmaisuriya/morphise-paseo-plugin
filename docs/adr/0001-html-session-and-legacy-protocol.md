# 0001. Preserve one HTML page session across presentation changes

- Status: proposed
- Date: 2026-12-03
- Supersedes: none
- Related records: none
- Owner: Morphise HTML rendering module
- Stakeholders: connected-client users, saved-page readers and agents with existing HTML tool configuration
- Review when: the host exposes a cross-platform embedded-page lifecycle API, or compatibility corpus reveals an incompatible page

## Context

Full-screen HTML creates a second frame and restarts page state. Existing agent configurations use a legacy upstream server name, and historical calls are recognized through that name. Sandbox excludes same-origin, but allows scripts/popups; policy permits HTTPS scripts/styles/fonts. [verified: client/polish/pages/html-item.tsx:111-114,196-207; shared/polish/html.ts:9-25; client/polish/pages/frame.ts:19-20; shared/polish/page.ts:150-155]

## Assumptions and unknowns

Preserving one mounted browsing context through host layout transitions requires a React Native Web/host trial; not yet verified. The installed SDK exports DocumentFrame({ url, testID? }) as an isolated local-document frame [verified: node_modules/@getpaseo/plugin/dist/client/ui.d.ts:161-165]. Exact native support, reachable URL transport, script isolation and lifecycle require matching host inspection/trial; the declaration alone does not settle feasibility. [unverified: actual host lifecycle/native capability trial named in parent plan]

## Decision drivers

Isolation and backward compatibility first, interaction continuity second, native styling third. Never relax same-origin restrictions to preserve state. Product branding must not require changing historical identifiers.

## Options considered

| Driver | One versioned page session | Serialize arbitrary script state | Keep two frames |
| --- | --- | --- | --- |
| Mechanism | Preserve browsing context where verified; presentation changes around it | Ask any page to export/reconstruct runtime state | Current separate full-screen instance |
| State fidelity | Strong when lifecycle trial passes | Cannot capture arbitrary closures/runtime reliably | State resets |
| Compatibility | Legacy names/policy retained, new writes versioned | Requires a new page contract for old documents | Preserves source but not interaction |
| Cost/risk | Moderate ownership refactor and tests | High complexity and unclear trust boundary | Small cost, fails desired continuity |
| Failure | Host remounts context | State incomplete or maliciously oversized | Duplicate scripts/filters reset |
| Reversibility | Keep legacy reader and per-page fallback | Difficult to migrate stored state | Easy but incomplete |

## Decision

Proposed: client HTML owner uses host/agent/page/revision identity and one live session where supported. This record decides only session ownership and presentation continuity. Existing tool names, caches, token confinement, resource permissions and saved source are compatibility constraints, not new decisions here. Canonical server naming and resource-policy versioning require separate proposed decisions before their implementation; accepting this record does not accept either. No network or same-origin permission expansion.

## Consequences

- Good: product names can change without breaking old agent configuration/transcripts; view changes need not reset controls on verified platforms.
- Bad: a bounded legacy reader remains; some platforms may require an explicit restart fallback. Tightening external resources requires user-visible compatibility handling.
- Undo: restore old presentation while retaining additive readers/data. Do not undo by deleting saved pages or token mappings. Prior external resource requests cannot be undone.

## Transition

Add page-session compatibility corpus tests first, retaining existing tool response parsing and folder-bound tokens. Introduce any needed session metadata additively. Validate same browsing context across inline/full screen before enabling. Naming/resource policy changes are outside this transition. Roll back presentation independently; remove a legacy reader only after a separate explicit migration proves no supported caller remains.

## How we will know it is followed

Old/new tool-name corpus, saved pages, token-folder two-agent rejection, page script-instance counter, resize/theme/full-screen state/focus, forged/stale message rejection, external-network policy and unavailable-checker tests. No native interactive-rendering claim without native host evidence.
