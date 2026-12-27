# End coordinator-only behavior when a legacy swarm stops

Status: verified; shipping v0.226.4. Session mode: minimal, execution mode: autonomous.

## Evidence

Starting a legacy swarm attaches coordinator instructions through agent.open.before and reloads the provider session. Stop archives workers, marks the swarm stopped and clears coordinator metadata, but does not replace the loaded instructions. The prompt's unconditional "Do not do the work" therefore survives. A test modelling loaded instructions reproduces that mismatch. The saved affected swarm is stopped and its protocol_in_message flag is false.

The provider reload API interrupts active turns. Stop can run inside the coordinator's own tool call, so calling reload there would cancel the caller. Metadata updates persist agent state only. References: server/team/runtime.ts startExisting/stopTeam; server/team/protocol.ts; the installed SDK agent.reload contract.

## Repair

Make the coordinator rule explicitly conditional on authoritative swarm status. Before handling each user request, the coordinator reads its own status. The existing coordinator management tool's status action remains read-only and available to that exact historical coordinator after Stop. Other actions still require active membership. A stopped response releases only the coordinator role, never user restrictions or permissions, and does not restart work.

On an interactive open of a stopped legacy coordinator, attach only the same stable management-tool definition and an explicit stopped instruction. Historical ownership comes from the persisted coordinator member and matching swarm/agent id, not arbitrary metadata. This supports existing stopped chats after a normal reopen or plugin update. Workers do not gain post-stop tools or ordinary-chat release instructions. Goal-driven Stop/Resume remains unchanged.

No forced provider reload, queued work message, worker restart or permission change. Old conversation text remains history; the current injected instruction explicitly supersedes only Morphise's earlier coordination role.

Compatibility: providers without appendSystemPrompt receive the release through a status-tool response and its stable description. Reopening cannot retract an old protocol message. This path is not claimed to repair every historical model conversation automatically; a real-model migration check is still required. The affected inspected chat has protocol_in_message false.

## Verification

- Stale live coordinator status returns stopped after metadata is cleared.
- Stopped opening attaches the release instruction and read-only status path, with stable definitions.
- Management mutations after stop, outsiders and workers remain rejected.
- Reopening after persistence reload retains stopped state; restart requires the existing explicit start path.
- Existing swarm, integration, goal and tool-contract tests plus typecheck.

The initial diagnostic asserted physical removal of loaded instructions. That demonstrates retention, but is not the repair's acceptance test: conditional instructions plus authoritative status are chosen to avoid interrupting active turns. No claim of a real-model behavioral test until one runs.

## Scope and rollback

Legacy swarm only. New goal-driven coordinators already allow inline work. Live Misa state and files are read-only during diagnosis. No release or live-chat repair performed yet. Rollback is the task diff; boards and membership history are preserved.

## Verification results

- Initial regression reproduced loaded coordinator-only instructions after Stop cleared metadata.
- Final targeted suite: 110 tests passed across swarm, opening-hook integration, stable tool contracts and goal runtime suites. Workers and outsiders remain denied; partial worker cleanup remains visible; goal membership takes precedence.
- Final typecheck and git diff --check passed after the boundary-test additions.
- Real OpenCode 2.5.1 / litellm/openai/gpt-6.1-sol verification on a separate Paseo 0.22.4 daemon: coordinator status returned running; Stop returned archived:[]; the same session then read marker.txt directly and returned ORDINARY_CHAT_VERIFIED. The timeline contains two completed swarm status calls and a completed read. No workers were created and no provider-session reload was used for the transition.
- The disposable daemon on port 18779 stopped without force. The normal daemon and affected Misa chat were untouched.
- Existing stopped-session opening was checked through the real plugin opening hook and persisted state, including cleared metadata and disabled status tools. Real-model migration from an old unconditional prompt remains unverified; the successful live case used the new conditional protocol from its start.
- Review: no blocking findings; message-only old-provider migration was raised and documented as a compatibility limit. The stable status tool now describes the release path too.

Live evidence: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/stopped-coordinator-live.log.

## Next actions

Release/install and recovery of the affected historical Misa chat are not performed. Do not infer the live verification repaired that historical chat. The next release can supply the stopped-role note at its normal session reopen; do not force-reload a working session or resume its swarm.

Approved shipping: commit/push fix-stopped-coordinator, merge its pull request into main, publish v0.226.4, and update the installed morphise plugin with its supported updater. Check historical stopped-role eligibility without starting workers or resuming project work. No daemon restart.
