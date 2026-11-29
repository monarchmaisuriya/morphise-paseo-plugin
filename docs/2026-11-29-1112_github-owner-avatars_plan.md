# GitHub owner avatars for project headings

- Date: 2026-11-29 11:12
- Status: done; full, because it adds Morphise's first outbound request for sidebar icons
- Repos: morphise. Files: shared/view-state.ts, shared/project-icons.ts, server/github-avatars.ts (new), server/project-icons.ts, client/project-folder-icon.tsx, client/sidebar-view.tsx, client/forms/tabs.tsx, README.md, CHANGELOG.md, tests
- Subagents: independent plan check only

## Context and problem

M's sidebar shows initials because none of the projects contains an icon file [verified: `find` over 7 projects, chat 2026-11-29]. The icons M wants are the GitHub owner avatars: `DTSL` (Brevo) and `pushowl` [verified: `git remote get-url origin` per project]. M chose an opt-in setting using public avatars only [decided: M, chat 2026-11-29, "1-a, 2- public"], and authorized finishing all work by best judgment [decided: M, chat 2026-11-29].

## Goals / Non-goals

- Goal: with the new setting on, projects whose `origin` is on github.com show the owner's avatar after custom and folder icons and before initials.
- Success metric: the 11 GitHub projects in M's sidebar show 2 distinct avatars after one fetch per owner. Guardrail: zero requests while the setting is off; zero hosts contacted other than `github.com` and `avatars.githubusercontent.com`. Checked at completion, 2026-11-29.
- Non-goals: GitHub tokens or private avatars, GitLab/Bitbucket, per-repository avatars, a user image picker, background refresh.

## What is true today

- Folder discovery runs in the `project.icon.read` RPC on the serving daemon, behind a 4-active/128-queued limit, and returns a nullable PNG data URI [verified: server/project-icons.ts:59-103].
- The heading picks custom, then folder (same host), then initial via `projectIconSource` [verified: shared/project-icons.ts; client/sidebar-view.tsx].
- Device look settings live in `viewStateSettings` and flow to the sidebar through `sidebarLook` [verified: shared/view-state.ts:8-66].
- Morphise already makes daemon-side fetches with `AbortSignal.timeout` and caches results under its cache folder [verified: server/polish/media/icons.ts:164-184].
- `https://github.com/<owner>.png?size=64` answers 302 to `https://avatars.githubusercontent.com/u/<id>?s=64&v=4` [verified: `curl -sI` for `pushowl` and `DTSL`, 2026-11-29].

## Options considered

| Aspect | Fetch on daemon, cache on disk | Fetch in client `<Image uri=github.com/...>` |
| --- | --- | --- |
| How | RPC reads remote, fetches, rasterizes, caches | Client points the image at GitHub directly |
| Fit | Reuses the icon RPC, limits and sharp pipeline | Every client and phone requests GitHub separately |
| Gives up | A disk cache to manage | Offline display; redirect control; one fetch per device |
| Cost/risk | Small; fixed hosts only | Leaks every client IP to GitHub; no size limit |
| Completeness | 9/10 | 5/10 |

RECOMMENDATION: fetch on the daemon, because one owner is fetched once, hosts and sizes are enforced in one place, and clients receive only PNG data.

## Decision

- New device setting `showGitHubAvatars`, default off [proposed: agent]. The client passes `githubAvatar: true` in the RPC only when it is on and Folder icons is on.
- Owner comes from `git config --get remote.origin.url` run with an argument list (no shell) in the registered root, 2 s timeout. Accepted forms: `https://github.com/O/R`, `git@github.com:O/R`, `ssh://git@github.com/O/R`. Owner must match GitHub's login rule `^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$` [proposed: agent].
- Fetch `https://github.com/<owner>.png?size=64` with `redirect: "manual"`; accept only a redirect to `https://avatars.githubusercontent.com/`; fetch that with `redirect: "error"`. 5 s timeout per request, 256 KiB limit, image bytes checked, rasterized to 64 px PNG [proposed: agent].
- Cache: `<PASEO_HOME>/plugin-data/morphise/github-avatars/<owner>.png`, refreshed after 7 days; failures remembered in memory for 1 hour; one in-flight request per owner [proposed: agent].

## Cost and scope

About 90 minutes (assumption). Cut first: SSH URL forms. Never cut: host checks and the off-by-default setting. Blast radius: the icon RPC input (compatible: new optional field), the heading, one device setting. Undo: turn the setting off; code removal restores v0.80.0.

## Design

```text
Heading -> project.icon.read {githubAvatar} (changed)
  -> folder discovery (same)
  -> no folder icon? -> git remote owner (new) -> disk cache (new)
       -> miss: github.com/<owner>.png -> 302 -> avatars.githubusercontent.com (new, outbound)
  -> PNG data URI -> same 16 px slot
```

1. Safe defaults: setting off by default; missing field means off.
2. Contract: compatible; `githubAvatar` optional, defaults false. Old clients never trigger fetches.
3. Quality: at most one fetch per owner per 7 days; 2 avatars for M's 11 projects.
4. Reliability: no stored user data; cache files are disposable.
5. Threat model: the owner string comes from a local git config M controls; validated before use. Outbound hosts are fixed; redirects are checked by host and scheme. Only the owner name and M's IP reach GitHub, which M accepted by choosing public avatars. Size and decode limits bound resource use.
6. Views: diagram above.
7. Observability: a log line per fetched owner and per failure (owner and HTTP status, no image data).
8. Accessibility: decorative image in an already named heading; setting has a label and hint.
9. Experiments: n/a.
10. Prerequisites: network access from the daemon.
11. Edge cases: no remote, non-GitHub remote, invalid owner, 404, timeout, redirect elsewhere, oversized body, corrupt cache.
12. Leverage: reuses the icon RPC queue; no new route.
13. Margins: 5 s and 256 KiB are generous for a ~3 KB 64 px avatar.
14. Growth: a token-backed lookup can replace the fetcher later.

## Risks and mitigations

| Risk | Likelihood | Impact | Mitigation / detection |
| --- | --- | --- | --- |
| Redirect to another host | Low | Request to unexpected host | Manual redirect, host allowlist; test |
| GitHub rate limit or outage | Medium | Initials shown | 1 h failure memory; log line |
| Stale avatar | Medium | Old picture | 7-day refresh |

## Acceptance criteria

- Given the setting off, when headings render, then no GitHub request is made and initials show.
- Given the setting on and an `origin` on github.com with no folder icon, then the owner avatar shows.
- Given a folder icon, then it wins over the avatar.
- Given a non-GitHub remote, invalid owner, failure, timeout or a redirect to another host, then initials show and nothing else is contacted.
- Given a cached avatar under 7 days old, then no request is made.

## Rollout and rollback

Local tests, then commit, merge, release and install per M's "finish all". Abort on any host-check failure. Rollback: setting off, or reinstall v0.80.0.

## Parts

| File | Op | Why |
| --- | --- | --- |
| server/github-avatars.ts | create | owner parsing, fetch, cache |
| server/github-avatars.test.ts | create | parsing, hosts, cache, failures |
| shared/project-icons.ts, server/project-icons.ts | change | optional flag, fallback to avatar |
| shared/view-state.ts, client/forms/tabs.tsx | change | setting |
| client/project-folder-icon.tsx, client/sidebar-view.tsx | change | pass the flag |
| README.md, CHANGELOG.md, package.json | change | docs and version |

### Avatar reader
- [x] Failing tests, then implementation. 9 reader tests pass; two never-red tests killed their mutants.

### Wiring and setting
- [x] Setting, RPC flag, heading. Typecheck and browser fixture pass.

### Ship
- [x] Full suite, live check, commit, merge, release, install.

## Independent check

Independent: present as is, 4 must-verify applied not re-checked. No blocking findings.

- Sign-off and release: M approved option A with public avatars and "finish all" (chat 2026-11-29), then "2 - yes" to shipping avatars before the rail [decided: M, chat 2026-11-29].
- Project count: 7 of the 11 sidebar GitHub projects are registered on the local daemon; tf-org-sync, sibml-transpiler, pushowl_event and popups are not, so they cannot get avatars from it. None of the 11 has a qualifying folder icon (pushowl_event's admin icons are under `staticfiles/admin/img`, not a searched folder) [verified: `paseo project ls --json`, `find`].
- Setting switch: the flag is in both the React Query key and the component key; a browser test switches it on and off [verified: client/project-folder-icon.tsx; client/project-folder-icon.browser.test.ts, seen failing before the change].
- Redirect handling: Node v24.22.1 (undici 7.30.1) returns the 302 with a readable `location` under `redirect: "manual"`; the target is parsed with `URL` and compared by protocol and hostname [verified: local run; server/github-avatars.ts].
- Notes applied: avatar step runs outside the 4 folder slots; cache moved to `plugin-cache/morphise/github-avatars`; atomic write via rename; remote read with `git remote get-url origin` (applies insteadOf). Old daemons strip the unknown `githubAvatar` key because `defineRpc` parses with a non-strict zod object [verified: paseo packages/plugin/src/rpc.ts:112].

## Changes made

- 2026-11-29: avatar reader, RPC flag, device setting, heading wiring, README, CHANGELOG, v0.81.0. Typecheck pass; full suite 1,451 passed / 24 skipped; live check: 7 projects to 2 owners, 4 requests, only github.com and avatars.githubusercontent.com.

## Open questions

None.
