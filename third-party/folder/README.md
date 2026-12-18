# Folder (ported)

Source: https://github.com/jjayjackie/Folder at commit d5ef6fd05c77f30a179f75edc5242e72eab63dd5, MIT licence (LICENSE in this folder).

Paseo builds plugin modules only from `client/`, `server/` and `shared/`, so the code lives in `client/folder/`, `server/folder/` and `shared/folder/`. The source's `index.client.tsx` is `client/folder/register.tsx`, and its `index.server.ts` is `server/folder/register.ts`. Relative imports were updated to match.

Changes from the source:

- Panel and settings screen ids are prefixed with `folder-`, so they cannot clash with Morphise's own ids.
- Five timer `unref` calls in `server/folder/` are cast through `unknown`, because Morphise type-checks server and client code together.
- Icons come from Morphise's kit (`client/ui/kit.tsx`) in `client/folder/actions.tsx`, `client/folder/editor.tsx`, `client/folder/panel.tsx` and `client/folder/ui.tsx`, which keeps them from being squeezed.
- Tests, docs, scripts and assets other than the folder icon are left out.

Morphise registers it from `index.server.ts` and `client/sections.tsx`. The panels show only while the Folder switch in Settings is on.
