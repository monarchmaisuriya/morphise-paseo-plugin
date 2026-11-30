# Workspace row spacing

- Status: implemented for v0.89.2; full because this changes a released interface.
- Scope: client/sidebar-view.tsx, client/sidebar-information.browser.test.ts, README.md, CHANGELOG.md and version metadata.

## Goal and constraints

Make dense sidebar rows readable without removing any enabled information. Preserve existing data sources, actions, accessible names and settings. No stored-data or API changes.

## Evidence and decision

Message preview and all metadata previously shared styles.subLine. AheadBehind and DiffText could wrap between values. [verified: client/sidebar-view.tsx, inspected before modification]

Decision: preview has its own line; metadata has a wrapping region with 12 px column spacing and 4 px row spacing. Individual counters do not wrap. Title badges do not shrink. Timestamp/runtime has a minimum 52 px column with 8 px separation. This fixes the owning layout rather than hiding fields. Extra information increases row height.

## Alternatives and risks

Reducing font size would retain competition for width; hiding fields violates information preservation. Wrapping adds height, accepted to preserve data. One-line mode and data collection remain unchanged. Existing Meta text still truncates long individual labels as before; no new truncation introduced.

## Acceptance and parts

- [x] Regression observed failing: metadata must sit below message preview.
- [x] Separate preview/metadata; keep all detail nodes and baseline counters.
- [x] Browser checks pass at 360/700 px, including diff counters, hover geometry and all existing sidebar workflows.
- [ ] Final typecheck/full suite, commit, merge, release and local update.

## Verification and limits

Fixture render inspected; no new real-app visual capture. Browser test permits up to 76 px for a preview-plus-metadata row instead of the former 52 px two-line bound. This is an intentional layout change, not a removed assertion about the original design. Hover stability assertions remain unchanged.

## Rollback

Install v0.89.1. No preferences or records are rewritten or deleted.

## Open questions

None.
