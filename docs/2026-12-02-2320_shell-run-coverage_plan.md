# Run controls for supported shell blocks

- Date: 2026-12-02 23:20
- Status: approved; full because this changes command execution affordances

## Goal and diagnosis

Offer Run for nonempty unlabeled code blocks and supported shell fences, including the supplied cd plus git push example, without running anything automatically. Current detection rejects untagged code unless every line starts with a dollar prompt. Named block shells allow bash/sh/zsh, while login-shell selection already supports dash/ksh/fish. [verified: client/run/web/command.ts:6-31; shared/run/row.ts:60-62; server/run/shells.ts:52-57]

## Decision

Unlabeled nonempty blocks offer Run as written; this is an affordance, not proof the text is valid shell. Explicit text/plaintext fences also offer Run because command snippets commonly use them; explicit programming/data languages stay excluded. Do not use a command-name allowlist, syntax guess, or execution probe: shells can invoke user functions, aliases and arbitrary programs. Prompted sessions retain command-only extraction; raw generic shell/console/session blocks without dollar prompts run as written. Mixed raw/prompt ambiguity preserves existing extraction when any prompt is present. Empty blocks remain excluded.

Expand named shells compatibly to existing login-shell names dash/ksh/fish, keeping fixed executable-directory lookup and clear missing-shell errors. Add shell fences for those names and common aliases terminal/posix. Explicit powershell/pwsh fences route through the existing encoded-command mechanism, resolving pwsh in the same fixed folders on Unix; missing named shells fail clearly. Windows retains its existing PowerShell runner. Dispatch is daemon-owned, never inferred from client platform. Existing command text, risk confirmation, chat ownership and no-auto-run behavior remain unchanged. [verified: server/run/shells.ts:16-24]

## Scope and tradeoff

Files: client/run/web/command.ts and tests, run-buttons.ts and browser test, shared/run/row.ts, server/run/shells.ts and tests, README/OVERVIEW/CHANGELOG/version. Existing unlabeled output/prose can now have Run; this deliberate tradeoff favors complete user-controlled access rather than unreliable shell inference. No new dependency, stored-data migration, remote mutation during tests or command probe. Unknown fence labels remain excluded rather than guessed.

## Verification

Pure tests cover exact screenshot shape with synthetic path, raw/prompt sessions, six Unix named shells, text aliases, Windows-only PowerShell fences, empty/programming blocks and existing risk confirmation. Browser test must run actual installer with synthetic chat/code markup and stub RPC boundary, prove button on unlabeled block, absent on explicit non-shell, no RPC before click and exact command on click. Existing shell resolution tests cover fixed lookup and missing shell. Full Morphise suite/typecheck/whitespace, fresh review/fixes, patch release and supported local update, registry PR. No real push or destructive command executed.

## Risk, rollback and done

Risk: mislabeled snippets can be submitted intentionally; no automatic execution and exact-text risk checks remain. Platform gate prevents PowerShell-on-Unix inference. Estimate 45 minutes (assumption). Revert release via supported plugin update if regressions; preserve existing untracked docs. Success: screenshot-shaped block gets a Run control and submits exact synthetic text only on deliberate activation. Guardrail: zero RPC submissions on rendering. Check on 2026-12-02.

## Independent check

Independent Run review found stale controls after language/empty transitions. Fixed reconciliation removes button/confirmation/timer when ineligible; shared DOM observer now includes fence-language attribute, and actual-installer browser regression covers removal/restoration and no automatic submission. Initial unlabeled detector test failed then passed. Browser fixture needed positioned code-block boxes and explicit shell:undefined assertion; no real commands executed.

## Changes made

Raw/unlabeled/plaintext snippets and shared supported shell vocabulary implemented. Named Unix and PowerShell resolution tested. Targeted browser and pure tests pass; final combined suite/review pending auto-fix integration.

## Open questions

None; execution and publishing delegated.

## Final verification

Combined release 0.93.0: npm run typecheck and git diff --check pass. Full Morphise suite with explicit UI runtime and Playwright: 213 files passed, 3 skipped; 1,588 tests passed, 24 skipped; 24.11 seconds. Native-device, real PR watcher prompts/notifications and installed-shell execution of newly added interpreters were not performed; only synthetic commands and stubbed vendor/agent boundaries were used for new behavior. Runtime-only audit reports zero findings; full development audit reports five existing tooling findings, not changed by automatic fixes. Root manifest minimum is Paseo >=0.18.2; SDK 0.18.2 typecheck passes. Plans retained.
