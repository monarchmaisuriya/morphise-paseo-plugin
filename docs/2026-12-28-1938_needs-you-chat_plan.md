# Reply in chat from Needs you

Status: approved. Session mode: minimal; execution mode: autonomous.

**Goal:** One quiet, accessible icon in the Needs you header takes the user to the chat shown in Activities. For a text question, focus the existing composer without changing its draft. For a permission prompt, open the chat directly. No settings, storage changes, or provider calls.

**Design:** `client/activities-panel.tsx` already knows the exact agent ID and its navigation handle. Use the documented agent-specific composer `focus()` for questions, and `navigation.openAgent` when focus is unavailable or the card contains permissions. Reuse the existing `Section.action` slot and `IconButton` in the card header. No new navigation layer, timers or retries. Older surfaces without navigation omit the shortcut. The [plugin API](https://paseo.sh/docs/reference/plugins.md) and installed `@getpaseo/plugin` declarations document that composer focus can open its agent tab and resolves once focused.

**Done:** Click or keyboard activation targets that agent; unavailable composer still opens the chat; permissions do not focus the composer; no message, draft edit or dismissal; no shortcut when there is no card. Existing Activities browser suite, typecheck, and a workspace browser check. Main risk is navigating to the wrong agent; use the panel's bound agent ID, never the globally focused composer. Scope is one UI action and its regression, with no new state. Reverting the patch or reinstalling the prior version removes the action.

**Delivery:** commit/push `needs-you-chat-shortcut`, merge its Morphise PR, publish `v0.226.14`, and install that tag using the supported updater. No daemon restart. Budget: 30 minutes before reporting an unresolved verification blocker.
