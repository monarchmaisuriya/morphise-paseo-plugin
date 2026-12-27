# Restore question navigation and agent-selected answer modes

Status: Morphise verified and approved for release/install; separate host keyboard fix in verification. Full because question UI and agent instructions change. Session mode: minimal; execution mode: autonomous.

## Task brief

Goal: restore auto-advance after a single answer and let agents choose multiple answers when options are independent. Plan, build, review and fix findings. Scope: Morphise's question behavior, session guidance and tests. No daemon restart, provider rewrite, question submission automation or stored answer migration. Done means browser regressions and hook tests pass, visual checks pass, and review findings are resolved. This request approves implementation and review; release/install is not explicitly requested in this turn and remains parked.

Approved: commit/push question-flow-controls, merge its Morphise PR, publish/install v0.226.12. The separate host keyboard fix is included in scope in /Users/monarchmaisuriya/Experiment/paseo-question-keyboard on fix-question-keyboard from origin/main. Host app release/restart is not part of the Morphise updater.

## Context and problem

Selecting a described single-choice answer does not advance, although plain choices do. Multi-select already exists but needs agent guidance rather than a forced client-side conversion.

## Diagnosis / what is true today

- Auto-advance is registered with QUICK, a selector that excludes option descriptions and previews. The same selector controls inline-chip layout. [verified: ../client/polish/web.register.ts:149-150; ../client/polish/web/restyle-css.ts:128-137]
- The existing regression explicitly expects described choices to stay on the current tab. Changing that expectation fails on existing code. Plain choices advance in the same run. [verified: ../client/polish/web/quick-replies.browser.test.ts:75-91,131-138; question-flow-red.log]
- The screenshot has descriptions and a selected first answer with Next still visible. The shared presentation/navigation selector therefore excludes this form.
- OpenCode's adapter maps multiple:true to multiSelect:true; the host renders checkboxes and serializes all selections. No missing data contract was found. [verified: /Users/monarchmaisuriya/Experiment/paseo-bridge-moves/packages/server/src/server/agent/providers/opencode-agent.ts:3296-3311; /Users/monarchmaisuriya/Experiment/paseo-bridge-moves/packages/app/src/components/question-form-card-core.ts:53-62,117-138]
- Alternative theory: all navigation broken. Disproved by passing plain-choice assertions. Root cause: a visual-layout classification also decides interaction behavior.

## Goals / non-goals

Success: single-select advances regardless of description/preview; multi-select retains all choices until Next; final answer never auto-submits. Guardrail: zero submissions from automatic navigation. Check before completion on 2026-12-27. No native-client auto-advance or provider changes.

## Options and decision

| Aspect | Separate behavioral selector | Change detailed options into chips |
| --- | --- | --- |
| Correctness | Preserve rich layout and single-select semantics | Sacrifices descriptions/readability |
| Scope | Existing registration and browser tests | Broad layout change |

Decision: separate eligibility. Keep QUICK for layout, export a single-choice surface selector for auto-advance. Existing handler remains the navigation owner and clicks only a next question tab, never the primary action. Add a narrow session-open hook instructing agents to use the available question tool's selection-mode field per question, not infer mode from prose or force checkboxes in the UI.

## Design and cost

Files: client/polish/web/restyle-css.ts, web.register.ts, web/quick-replies.browser.test.ts; new server/question-guidance.ts and its tests; index.server.ts registration/cleanup; README and this plan.

The hook follows file-links.ts: preserve earlier instructions, avoid duplicates, skip history/title-helper and providers that cannot receive appended instructions. Guidance says independent combinable options use multi-select; mutually exclusive alternatives use single-select; agent decides without asking the user which widget to show. Use only schema fields the tool exposes. Examples: multiple:true for OpenCode, multiSelect:true where provided. Existing questions remain as authored. No new tool, permission or outbound call.

Empty/missing navigation: no automatic action. Disabled options and navigation remain inactive. Links inside options never cause advancement. Final question, checkboxes and custom text stay manual. Cleanup removes listeners; switching tabs before the scheduled action invalidates it. Test rapid interaction, keyboard and remount limits with existing fixture.

Compatible: no schema or stored-data change. Defaults stay single-select when the agent omits the field. Prompt influence is guidance, not a guarantee of model compliance. Native UI keeps host behavior. Web styling uses existing theme/focus rules; target keyboard access and 360px reflow. Design references: craft.md and critique.md. No reliability target for a service, data-retention change, experiment or new capacity. Observable failure is a wrong active question or any automatic submission. Rollback: revert source diff; installed version remains unchanged until separately approved.

Estimate assumption: implementation/tests 0.2-0.5 h; review/visual check 0.2-0.5 h. Main risk: broadening navigation to a non-radio control, prevented by semantic selector and negative tests. No new dependencies. Existing handlers own state and question identity; no second state machine.

## Acceptance criteria / parts

One cohesive change; settings-to-runtime walking skeleton is unnecessary because no settings or new data path is introduced.
- [x] Detailed and preview single-choice cards advance; text, checkbox, last-question and disabled navigation do not submit or advance accidentally.
- [x] Agent guidance reaches supported sessions once, preserves existing instructions, and states agent-owned per-question choice.
- [x] Targeted tests, typecheck and browser checks pass; independent review findings fixed.

## Independent check

Independent plan check: no blockers; one must-verify and two notes. Applied: the navigation cue now follows SINGLE_CHOICE, not chip layout. Budget: one hour for this plugin change; no reduction in non-submission or regression checks. Real-host component verification uses actual QuestionFormCard source and React Native Web, with presentation dependencies stubbed. Browser tests must execute with PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright and PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers.

## Changes made / decision log

- Retain stacked descriptions and previews; change only auto-advance eligibility.
- Preserve provider-native multi-select support; do not reinterpret already-authored radio questions.
- Red browser regression failed at detailed single choices; plain choice and keyboard navigation had passed first.
- Green initial tests: browser regression plus two guidance tests passed; typecheck passed.
- Real host component: described mouse selection advances, revisiting retains the answer, both checkbox choices survive, final selection does not submit, explicit Submit includes every answer, and a rapid manual tab change cancels stale automatic navigation.
- Keyboard limitation: actual host component plus the available React Native Web runtime throws "Cannot read properties of undefined (reading 'detail')" in isNonAnsweringClick before selecting an Enter answer. The plugin's standalone keyboard test passes. Initial theory that keydown timing caused this was disproved; the host reads event.nativeEvent without supporting the native keyboard-event shape. No host source is changed. A host fix/release is outside this Morphise-only scope and remains parked, not claimed fixed.
- Local host harness: /private/var/folders/vm/dcb_27hs4t50mktlkq73b7ww0000gn/T/opencode/question-real-host.cjs. Presentation stubs limit visual fidelity; actual selection and submission logic is used.
- VERIFY: PLAYWRIGHT_MODULE=/tmp/morphise-parity1226/ui/node_modules/playwright PLAYWRIGHT_BROWSERS_PATH=/tmp/morphise-parity1226/browsers npm test -- client/polish/web/quick-replies.browser.test.ts server/question-guidance.test.ts: PASS, 3 tests, no skips. Covers descriptions, previews, disabled tabs, links, multiple checked values, last-question non-submission, opt-out, cleanup and hook capability gates.
- VERIFY: npm run typecheck: PASS, exit 0. git diff --check: PASS, exit 0.
- Workspace browser at 360px: detailed answers remain readable and stacked. Mouse choice moved to Question 2 and focused its tab; submission counter stayed zero. Native-device behavior and model adherence to guidance were not tested.
- Final independent diff review: no new blocking, must-verify or note findings. Static review only; explicitly does not clear the recorded host keyboard limitation. No release or installation performed. Task worktree retains the source diff and plan.

## Open questions

Host full browser suite setup is blocked by incomplete checkout dependencies. Isolated actual-component verification passes after normalizing native keyboard and wrapped pointer events. No implementation question; host delivery must distinguish source verification from an installed app release.

## Host keyboard fix

The question row assumes onPress always supplies event.nativeEvent. React Native Web 0.21.2 PressResponder passes a native KeyboardEvent on keyup, so reading detail throws. Normalize the union at isNonAnsweringClick, retain MouseEvent double-click filtering, and test Element targets before link lookup. Native handling returns before DOM access. No listener workaround, synthetic answer or exception swallowing.

Owning files: packages/app/src/components/question-form-card.tsx and its browser test in the isolated Paseo worktree. Add real Enter selection for radios and multiple checkboxes, preserve explicit-only submission. Existing source test runner is blocked before execution by missing @legendapp/list/react-native.mjs and several dependencies. Independent real-component harness turns the previously failing Enter path green; lint passes with zero warnings/errors. Typecheck in progress.

Acceptance: Enter selects, selecting multiple boxes keeps each, no automatic submit, links and repeat pointer clicks remain non-answering. Reversible two-file source change, no schema/data/API change. Review the exact diff before delivery. Keep unrelated source checkout changes and running sessions untouched.
