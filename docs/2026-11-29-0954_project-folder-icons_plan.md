# Project-folder icons in Morphise

Date: 2026-11-29 09:54
Status: implementation complete with verification gaps; full, because a user-facing filesystem read crosses a trust boundary
Repos: morphise. Folders: client, server, shared. Subagents: independent plan check only.

## Context and problem

M wants the existing project-heading letter tiles to show icons discovered from project folders, matching the supplied native-sidebar screenshot. Preserve layout, custom Morphise decorations, Folder icons preference, folding and fallback. M authorized best judgment and completing all parts without pauses in chat. No commits, release, installation update or Paseo edits authorized.

## Goals / Non-goals

Success: eligible fixture projects show their actual folder icon in the real sidebar at 360 and 700 CSS pixels. Guardrail: zero reads outside verified project roots and zero automatic network requests. Check at completion on 2026-11-29. Non-goals: Paseo-uploaded custom icons, arbitrary image picker, full filesystem search, Agents board tiles, new settings, release work and GenUI work.

## What is true today

- Heading selects workspace project or explicit project ref and renders custom decoration or letter tile; folding/hover replace the icon with a chevron. [verified: client/sidebar-view.tsx:1418-1488]
- SDK project actions expose list/subscribe, no icon-image retrieval. Installed SDK is 0.16.0-beta.1. RPC handler receives the serving daemon's Paseo API. [verified: node_modules/@getpaseo/client/dist/index.d.ts:151-154; node_modules/@getpaseo/plugin/dist/server/contracts.d.ts:8-10; package.json:29]
- Project descriptors carry projectId/projectRootPath. [verified: installed @getpaseo/protocol/dist/messages.d.ts:11353-11367]
- Current image reader validates containment but supports raster extensions only and up to 12 MB. It cannot directly serve SVG icons. Existing dependency loader can load sharp without bundling it. [verified: server/polish/media/image.ts:23-30,118-153; server/polish/media/plugin-require.ts:55-63]
- Heading assumes a host-qualified project reference; taskHost identifies the daemon serving plugin RPC. Direct caller group rendering already provides those refs. No existing folder-icon loader found. [verified: client/sidebar-view.tsx:196-243,1418-1421,2048]

## Options considered

| Aspect | Public host icon API | Bounded folder discovery |
| --- | --- | --- |
| How | Fetch native resolved icon | Resolve registered project, inspect conventional icon files |
| Fit | Ideal shared ownership, unavailable in installed public API | Uses supported plugin RPC and server filesystem APIs |
| Gives up | Cannot implement with available API | Not exact native discovery/custom-upload parity |
| Cost/risk | Requires upstream API work or unsupported internals | Small bounded reader and security tests |
| Failure | Missing API blocks | Missing/unreadable icon retains letter; unexpected failures logged |
| Evidence | SDK declarations above | Existing server RPC and dependency-loader patterns |
| Completeness | 3/10 now | 9/10 for folder-icon goal |

RECOMMENDATION: bounded folder discovery because it meets the requested folder-image behavior without importing host internals.

## Decision

Use a project-ID based additive RPC with expected root path. The daemon resolves that project from its own project list and refuses mismatches before discovery. [proposed: agent; authorized discretion: M, chat 2026-11-29]
Keep Morphise custom icon first, folder icon second, letter last. Folder icons off suppresses discovery. Only same-host headings request the selected daemon, avoiding ambiguous remote IDs. [proposed: agent]

## Cost and scope

Estimated one focused local implementation session, assumption (no comparable historical timing measured). Main risk is unsafe filesystem/image handling; mitigate with real fixture tests and rasterized output. Blast radius: additive icon RPC, heading image branch, documentation. No persisted-data changes. Undo by removing the additive registration and heading integration; original letter behavior remains intact.

## Design

```text
Heading (changed) -> project-ID RPC (new) | daemon boundary
 -> registered project + expected-root check (new)
 -> bounded contained icon discovery (new) | untrusted repository boundary
 -> validated/rasterized PNG (new) -> same fixed tile slot (changed)
```

1. Safe defaults: no arbitrary requested file path. Input projectId and expected root must be nonempty, bounded strings; missing project/root mismatch returns no icon without disclosing paths.
2. Contracts: compatible additive project.icon.read RPC returns nullable PNG data URI. No migration or SDK upgrade.
3. Quality: at most 64 searched directories, 512 entries inspected per directory, 32 candidate decodes, 256 KiB per input, 4 million decoded pixels; output 64x64 PNG maximum. No recursive scan of src/node_modules/git/build. Conventional favicon/icon/logo names in public/static/assets/images/img, root, and bounded packages/apps children. Recognize morphise.png and package.json icon only if later explicitly approved (not this change).
4. Reliability: no stored data, no timer or persistent cache. Request completes under normal plugin RPC timeout; no automatic retries. Dependency errors are logged and image is unavailable, not mistaken for a valid image.
5. Threat model: client cannot choose filesystem roots; registered project and exact expected-root match prevent wrong-daemon ID reuse. Canonical paths and single-linked regular-file checks refuse symlink escapes/hardlinks/devices; bounded reads and decode limits constrain resources. SVG rejects external-reference/doctype/entity/script constructs before rasterization; raw SVG is never sent to client. No outbound fetches.
6. Views: diagram above covers both runtimes. No new deployable service.
7. Observability: unexpected RPC/decode dependency errors logged with project ID, not image contents. Missing icon is normal and retains letter.
8. Accessibility: icon is decorative within already named heading; no new focus target or changed hit area. Preserve theme, layout and controls. Source guidance: design/ADAPTATIONS.md, impeccable/WORKFLOW.md, impeccable/reference/polish.md and craft-floor.md. Check dark/light and narrow/wide via browser fixture; native uses React Native Image, native device verification not available.
9. Experiments: n/a, no A/B experiment.
10. Prerequisites: existing dependency tree shared into worktree; installed sharp 0.35.5, plugin SDK 0.16.0-beta.1, local browser-test runtime. Public sharp constructor documentation is unversioned; installed declarations and source cross-check APIs before use.
11. Edge cases: absent/invalid/oversized icons, missing folders, unsupported ICO (retain fallback unless another supported file exists), escaped links, corrupted image, removed project, stale asynchronous response and host changes. Cancel stale client updates; rerun on project/root/iconRevision changes and remount. No polling.
12. Leverage: cover root project, public icon, monorepo package, no icon, decorated icon, disabled icon, remote host and revised icon scenarios.
13. Margins: limits are conservative product choices, not measured filesystem distributions; 64px output gives margin for the existing small tile. Limit exhaustion leaves letter rather than scanning more.
14. Growth: replace reader with public resolved-icon API when available; do not add internal imports now.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation / detection |
| --- | --- | --- | --- |
| Folder image outside root | Medium | File disclosure | canonical containment + single-link checks; escape fixture |
| Bad or huge icon | Medium | Decode cost/broken image | byte/pixel/candidate limits, raster output; malformed fixture |
| Old request lands after host/project change | Medium | Wrong icon | identity-scoped effect cancellation, browser test |
| Missing public native-icon API | Certain | Native custom uploads not mirrored | explicitly folder-discovery scope, no unsupported internals |
| Unknown snapshot in partial hydration | Medium | Missing icon temporarily | no request until project/root and host are known; existing letter remains |

## Acceptance criteria

- Given a registered same-host project with public/favicon.svg or PNG, when shown, then heading displays its image in the existing slot.
- Given multiple candidates, when discovered, then conventional priority is deterministic and SVG/PNG outrank ICO.
- Given no valid image, invalid/oversized image, or unsafe links, then no unsafe bytes are returned and letter fallback remains.
- Given a custom Morphise icon or disabled Folder icons, then custom/hidden presentation wins and no folder request occurs.
- Given another host or mismatched expected root/unknown project, then this daemon returns no icon and no cross-project image appears.
- Given changed identity/revision or late responses, then stale images cannot replace the current project's image.
- Given hover/collapse, then existing chevron and folding interaction remain.

## Rollout and rollback

Local worktree and fixture tests only. Entry gate: checked plan and M's completion authorization. Exit: typecheck, new filesystem/browser tests and full suite pass. Abort on containment failure. Last safe state is 9efc8a3. No production rollout. Remove only this change's integration to restore letter-only behavior; no data cleanup required. Do not delete worktree while changes are uncommitted.

## Parts

| File | Operation | Why |
| --- | --- | --- |
| shared/project-icons.ts | create | bounded additive RPC |
| server/project-icons.ts | create | registered-project resolution and contained discovery |
| server/project-icons.test.ts | create | real filesystem and registration tests |
| index.server.ts | change | register reader |
| client/project-folder-icon.tsx | create | cancellable lookup and image fallback |
| client/sidebar-view.tsx | change | integrate in existing icon slot |
| client/project-folder-icon.browser.test.ts | create | render and lifecycle tests |
| README.md | change | discovery/privacy/limits |

### Reader
- [x] Write failing fixture test, implement bounded lookup and registration, add adversarial/limit cases. RPC fixture returns PNG and refuses escaped/unknown project inputs.

### Sidebar
- [x] Integrate fixed-size image with precedence and stale-result handling. Wide/narrow/light/dark browser component fixture passes. Gap: browser test was not observed red before implementation and no mutant probe performed; full-heading precedence remains inspected, not newly asserted.

### Verification and docs
- [x] Update README and run typecheck, targeted tests and full suite. Final npm run typecheck exit 0. Final full suite with MORPHISE_UI_RUNTIME=/Users/monarchmaisuriya/Experiment/paseo/node_modules PLAYWRIGHT_MODULE=/Users/monarchmaisuriya/Experiment/paseo/node_modules/playwright: 182 files passed, 3 skipped; 1433 tests passed, 24 skipped. No native-device or installed-daemon verification performed.

## Independent check

Independent: present as is after four must-verify corrections, applied not re-checked. Reader confirmed architecture and existing behavior. Authorization: current host checks inbound permissions before dispatch (Paseo session.ts:2398), plugin RPC requires daemon.manage (authorization/operation-permissions.ts:151); registered-project/root checks narrow object identity, not per-project user permissions. Resource limits: four active requests plus 128 queued, three-second work budget checked between operations and sharp one-second processing timeout. Native filesystem calls cannot be forcibly cancelled; this is a documented limitation, not a hard elapsed-time guarantee. Installed sharp 0.35.5 declarations and dist/output.mjs:1565-1594 confirm APIs; first real SVG fixture passed. Browser entry gate requires explicit runtime environment and non-skipped test count. Budget: 90 minutes assumed; cut additional filename/directory coverage first, never containment tests. No contested findings.

## Changes made

Reader and sidebar implementation complete in isolated /Users/monarchmaisuriya/Experiment/morphise-project-folder-icons, branch project-folder-icons. Final validation after queue correction: typecheck passed; full suite 1433 passed / 24 skipped, including new icon browser test. No commit/release/install change. Ship-check gap: browser red-before-green and full-heading precedence coverage remain incomplete, so do not describe verification as exhaustive.

## Open questions

None. M authorized best judgment and completion; no release/install/commit authorization inferred.
