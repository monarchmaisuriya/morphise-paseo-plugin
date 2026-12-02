# Remote detail presentation root cause

## Outcome

Graphical service header marks, host Markdown and a 960px viewport-bounded desktop detail card replace literal icon names, plain text and the host's default 520px card. No task/reminder persistence or remote mutation behavior changes.

## Mechanism and root cause

The plugin passed icon identifier strings into Modal.icon, which is ReactNode and is rendered directly. Description content used Text by design. The public plugin Modal API exposes body styling but no card width. The test fixture omitted icon rendering and used a different width, masking host contract failures. [verified: client/task-detail.tsx; installed @getpaseo/plugin/dist/client/ui.d.ts:5-23,154-158; paseo/packages/app/src/plugins/react-native/modal.tsx:18-24; paseo/packages/app/src/components/adaptive-modal-sheet.tsx:92-96]

Jira's existing description flattening also discarded block boundaries. A compatible optional descriptionMarkdown field now preserves supported formatting server-side; the original description field remains unchanged for editing compatibility. Text escaping preserves literal markup/entities and safe link destinations. Attachments remain visible placeholders.

## Structural fix and prevention

Use rendered ServiceIcon values at the modal boundary, host Markdown at the content boundary and a desktop-only adapter matching only the dialog containing the owned remote-item-detail marker. Effect cleanup removes that rule. Browser tests now model the actual icon contract/default width and assert header SVG, 960px detail width, unrelated edit width and cleanup. Converter tests pin formatting and literal escaping. Recurrence test: no for these supplied inputs and host contract; future host markup changes remain a disclosed compatibility risk.

## Verification and limits

Typecheck passes. Full Morphise suite: 1,522 passed, 24 skipped; 202 files passed, 3 skipped. Browser test checks routing to the host Markdown component rather than reproducing its implementation. Actual host HTML normalization preserves escaped image/HTML syntax in a direct probe. Native/device and actual host Markdown visual checks not run. Keep the host renderer as owner rather than introducing a second Markdown engine.
