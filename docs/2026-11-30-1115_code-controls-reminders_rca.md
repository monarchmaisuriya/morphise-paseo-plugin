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
