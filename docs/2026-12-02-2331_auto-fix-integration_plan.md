# Auto-fix integration

- Date: 2026-12-02 23:31
- Status: implementation complete, pending integrating-session review and wiring; full, because this adds opt-in background prompts and persisted state.
- Scope: new client/auto-fix/, server/auto-fix/, shared/auto-fix/, registration modules, NOTICE.md.

## Context and outcome

Bring the upstream pull-request watcher into Morphise without running or installing the upstream checkout. Preserve the composer pill, agent panel, slash command, settings, timeline, CI/review/conflict detection and per-problem loop guard. Root entry wiring, metadata changes and final independent review belong to the integrating session.

## Evidence and research

- Upstream: https://github.com/RoryDotGG/paseo-auto-fix at ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. All runtime source files read before porting. MIT copyright and permission must travel with the port. [verified: upstream LICENSE, index.client.tsx, index.server.ts, client/*, server/*.ts, shared/*.ts]
- Installed development SDK is 0.16.0-beta.1 and has no server notifications member. Upstream uses that member. Notifications require Paseo 0.18. [verified: node_modules/@getpaseo/plugin/package.json:3; dist/server/contracts.d.ts:35-46; https://paseo.sh/docs/plugins/reference.md#notifications]
- Existing Morphise contributions return cleanup functions and use Vitest. Reuse those conventions. [verified: index.server.ts; server/run/register.test.ts; package.json:24-37]

## Options and decision

| Aspect | Adapt MIT port | Rewrite independently |
| --- | --- | --- |
| Existing behavior | Reuse upstream contracts, event detection and UI shape | Reconstruct all behavior |
| Risk | Known upstream gaps need structural fixes | More parity gaps and new defects |
| Effort | Lower | Higher |
| Decision | Adopt | Reject: no feature benefit |

[decided] Adapt the MIT implementation, namespace persisted metadata to Morphise, validate stored ownership, propagate persistence failures, and reserve prompt attempts durably before sending. Never use a silent success fallback for invalid settings. Bound polling, attempts and instructions. Explicit user opt-in remains required; automatic detection is off by default. Agent tools operate only on their caller and cannot grant initial consent. Prompts preserve the agent's permissions and require existing confirmation policies for commits, pushes and GitHub writes.

## Design and failure handling

```text
Explicit opt-in -> durable agent metadata [new]
                       |
             read-only gh observations [new]
                       |
              event detection and queue
                       |
       idle + consent + durable attempt reservation
                       |
          one agent prompt -> timeline + panel [new]
```

Metadata is the owner of enablement and loop counts. A failed write must stop that agent's timer and surface the error. Reservation before sending deliberately favors at-most-bounded attempts over guaranteed delivery after a crash. Settings failure stops automated activity instead of silently choosing defaults. Timers and per-agent operations are serialized; disposal waits for in-flight operations and forbids later delivery. Queued facts are revalidated against fresh snapshots at turn end. Archived agents are durably disabled before eviction.

Threat boundary: GitHub text is untrusted task data sent only to the opted-in agent's provider; it must not override system instructions or authorize unrelated actions. Watcher CLI calls are reads only, use argument arrays, and validate explicit URLs as github.com PR URLs. Enterprise hosts are not supported by this integration. Host authentication is owned by Paseo. Invalid, foreign-owner or malformed persisted state fails visibly rather than being adopted.

UI stays within React Native and host theme colors; loading, empty, error and busy states remain visible. Design references: orchestrator references/design/ADAPTATIONS.md, impeccable/WORKFLOW.md and impeccable/reference/craft-floor.md. Native layout, contrast and focus still need live app verification.

## Acceptance criteria and test list

| Behavior | Check |
| --- | --- |
| Opt-in and ownership | No watch or enable tool on an unconsented agent; foreign stored agent id rejected |
| Persistence | Failed enable writes reject and start no timer; pre-send reservation failure sends nothing |
| Events | Settled CI only; latest reviews; unresolved threads; own/bot filtering; conflicts; merged/closed stop |
| Queue | Running agent gets no prompt; fresh turn-end snapshot drops stale events |
| Loop limit | Unchanged fact dedupes; repeated failing heads reach bound; recovery clears pause |
| Lifecycle | Restore only valid enabled states; archive disables; cleanup stops timers and future effects |
| Boundaries | No real subprocess/network/agent sends in tests; mocked third-party SDK/process only |
| Contracts | RPC names and schemas load; invalid URLs/settings are rejected |

## Parts

- [x] Port shared contracts and read-only GitHub adapters with tests.
- [x] Port watcher and registration with persistence, consent and cleanup adaptations; targeted regression tests.
- [x] Port native UI contributions and licence; targeted checks and handoff.

## Rollout and rollback

Minimum runtime: Paseo >=0.18.2; use matching 0.18.2 development SDK for local daemon parity. Integrating session owns package and manifest updates. Register contributions only after targeted tests and typecheck. Do not reload or run a live watcher from this worker. Roll back by removing registration calls; persisted metadata remains inert and can be retained.

## Cost, metrics and limits

One bounded integration pass; estimate unmeasured. Blast radius is new contributions plus agent metadata only. Success in isolated tests: one prompt per actionable batch, zero prompts before consent, zero watcher GitHub mutations. Runtime success and guardrail checks belong to the first supervised opt-in trial; no production access is requested. Fixed snapshot caps inherited from upstream: 100 checks, reviews, threads and issue comments, 50 comments per thread. A truncated connection must fail visibly rather than misreport complete results.

## Independent check

Independent code review identified restoration poisoning, stale queued-policy delivery and idle/send admission race. Restoration now retries after failure, invalid records quarantine individually, Off bypasses global restore and clears corrupt consent, queued events revalidate current trigger/bot policy, and send explicitly requests host queue admission. Installed SDK 0.18.2 confirms non-agent queue capability; manifest min is 0.18.2. Independent refutation ruled out all original candidates. Final disposal-after-settings await gap reproduced in a controlled test and fixed with lifecycle fences after final policy read and immediately before send. The 21 watcher tests pass, including zero sends/timers after disposal during the final settings read.

## Changes made

- Shared contracts, server watcher/adapters/tools and client contributions implemented within the owned directories. NOTICE.md carries the complete upstream MIT text.
- Registration API: client/auto-fix.register.tsx exports registerAutoFixClient(client), returning synchronous cleanup; server/auto-fix.register.ts exports registerAutoFixServer(server), returning asynchronous cleanup.
- Targeted verification: `npx vitest run server/auto-fix client/auto-fix`: 7 files passed, 30 tests passed. `npx tsc --noEmit --pretty false`: exit 0. `git diff --check`: exit 0.
- Mutation probe: temporarily skipping the fixing-state persistence write caused the reservation-failure regression to fail with `promise resolved ... instead of rejecting`; save restored and final tests passed. Other tests were characterization-style green first and have not individually killed mutants; do not claim full red-before-green coverage.
- No full suite, live reload, real GitHub request, real agent prompt, runtime notification, or UI render executed. Full suite excluded by task scope. Final fresh review belongs to the integrating session.

## Integration notes and deliberate differences

- Add both registration calls to the respective root entries and invoke their returned cleanup functions. Server cleanup must be awaited or included in the returned cleanup promise.
- Set runtime requirement to >=0.18.2; notifications require 0.18. Development SDK 0.18.2 matches the supplied daemon version. Development SDK is now 0.18.2; direct typed notifications replace the structural interface. Root entries register client/server cleanup; server cleanup awaits watcher disposal.
- Metadata keys are morphise.auto-fix.state and morphise.auto-fix.consent. The port intentionally does not adopt another plugin's persisted states.
- Agent tools appear only on consented, non-background agents. They cannot select another agent, grant initial consent, reset an active watch's attempt budget or retarget its PR. Turning off revokes consent.
- Automatic detection requires both the host switch and existing per-agent consent; never-consented agents remain off. Existing consented state restores at first SDK contact, not eagerly on subprocess boot.
- GitHub.com PRs only. Snapshot connection overflow fails visibly rather than acting on a partial PR. Logs remain best effort with an explicit unavailable message.
- The watcher never writes to GitHub. Generated prompts request approvals for external writes and history changes instead of unconditionally telling agents to commit and push. This is a safety adaptation, not exact upstream prompt text.
- Attempt reservation happens before send: a crash or ambiguous send failure can consume an attempt without delivery. This prevents losing the loop budget across a restart; explicit re-enable resets it.
- A native React Native panel, theme colors, accessible labels, busy states and error feedback are included. Live wide/compact, dark-mode, contrast, focus and notification verification remain necessary.

## Open questions

None. Integration session handles root wiring, SDK/manifest update and live UI validation.

## Final verification

Combined release 0.93.0: npm run typecheck and git diff --check pass. Full Morphise suite with explicit UI runtime and Playwright: 213 files passed, 3 skipped; 1,588 tests passed, 24 skipped; 24.11 seconds. Native-device, real PR watcher prompts/notifications and installed-shell execution of newly added interpreters were not performed; only synthetic commands and stubbed vendor/agent boundaries were used for new behavior. Runtime-only audit reports zero findings; full development audit reports five existing tooling findings, not changed by automatic fixes. Root manifest minimum is Paseo >=0.18.2; SDK 0.18.2 typecheck passes. Plans retained.
