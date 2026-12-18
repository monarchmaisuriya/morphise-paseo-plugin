# Folder (ported)

Source: https://github.com/jjayjackie/Folder at commit d5ef6fd05c77f30a179f75edc5242e72eab63dd5, MIT licence (LICENSE in this folder).

Changes from the source:

- Panel and settings screen ids are prefixed with `folder-`, so they cannot clash with Morphise's own ids.
- Five timer `unref` calls in `server/` are cast through `unknown`, because Morphise type-checks server and client code together.
- Icons come from Morphise's kit (`client/ui/kit.tsx`) in `client/actions.tsx`, `client/editor.tsx`, `client/panel.tsx` and `client/ui.tsx`, which keeps them from being squeezed.
- Tests, docs, scripts and assets other than the folder icon are left out.

Morphise registers it from `index.server.ts` and `client/sections.tsx`. The panels show only while the Folder switch in Settings is on.
