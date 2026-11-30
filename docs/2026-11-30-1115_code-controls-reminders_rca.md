# Code controls and reminder alignment

## Root cause

The Run adapter repositioned host Copy only when its accessible label equalled Copy code. The host changes that label after copying and translates it. Both controls could therefore occupy the same corner. [verified: client/run/web/run-buttons.ts; host highlighted-code-block.tsx:217]

## Structural fix

Select the host's markdown-ignored direct button independently of its label; reserve 24 px Run hit area and a 40 px Copy offset. Confirmation occupies its own line, preserving Copy. No command from screenshots or fixtures is executed.

Workspace reminders previously shared inline metadata. In multi-line rows the reminder now occupies the trailing column's third line, below runtime and aligned with Git metadata. Placeholder heights preserve alignment when age/runtime is absent. All information remains; one-line rows retain inline reminders.

## Verification

Code-control browser regression covers Copy code, Copied, a translated label and expanded confirmation. Sidebar browser regression verifies reminder below runtime, aligned at the right edge and Git metadata baseline. Typecheck and targeted browser tests passed; full release suite is recorded in the release result.

## Limits and rollback

Host Copy markup remains an internal integration dependency, now independent of localisation and copy state. Fresh real-app render not executed in this pass. Rollback: install v0.89.2. No records or settings migrated. Recurrence test: label changes cannot restore the original collision because labels no longer select the layout rule.

## Shipped-wrapper correction

The label-only diagnosis was incomplete. The installed Paseo app bundle uses BlockCopyButton (module 4240) with a markdown-ignored positioned View containing ToolbarButton. The source checkout used for the original fixture had a direct Pressable. Restricting the selector to buttons therefore missed the actual positioned owner. [verified: /Applications/Paseo.app/Contents/Resources/app-dist/_expo/static/js/web/index-3589b51598924fb6d64209cbd48da2fa.js, BlockCopyButton module]

The corrected rule positions the direct markdown-ignored container regardless of its element type. The regression now uses the shipped nested wrapper and 32 px toolbar button; it failed before the correction and passed after. Typecheck and full suite passed: 1,501 passed, 24 skipped. [verified: code-wrapper-fix-tests.log]

This proves the wrapper-shaped reproduction, not a new live desktop capture. The correction is included in v0.89.4.
