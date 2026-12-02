# Working indicator variants and controls

- Status: approved; full because user-facing settings and profile fields change
- Date: 2026-12-02 23:20

## Goal and current facts

Extend the existing turn-footer working indicator, not sidebar state marks. Seven styles, three sizes and theme tint choices already live under the restyle settings with a shared live preview. [verified: shared/polish/prefs.ts:19,82-83,107; client/forms/polish-tabs.tsx:246-261; client/forms/previews/web/loader-tile.tsx]

## Decision and scope

Add ring, dualring, bars, pulse and bounce variants. Add optional loaderSpeed (slow/normal/fast), loaderDirection (normal/reverse), loaderWeight (thin/regular/bold) and loaderCustomColor (validated six-digit hex). Defaults preserve existing animation timing, normal direction and regular stroke. Existing loader/size/color unchanged. Custom color overrides theme tint only when valid. Reset removes new keys and restores existing defaults. Controls remain in the existing restyle group, desktop/web only; native unchanged. Preview receives exact new choices through CSS variables and shares the animation definitions. Reduced-motion disables all animations.

## Options, cost and risks

Extending the existing vocabulary and CSS is selected over a new animation subsystem: fewer owners, no dependency, no global timer. Estimate 45 minutes (assumption). New keys survive older tolerant readers; new enum choices may revert to default if saved by an older version. No migration/network/auth changes. Host DOM sensitivity remains existing documented risk. Revert via previous release; stored settings remain readable through tolerant schema.

## Acceptance and verification

Tests: schema/default and invalid values; root choice publication; each variant renders in browser, speed/direction/stroke/tint applied, reduced-motion freezes, clearing customization restores defaults. Existing loader styles and settings preview remain. Full typecheck/suite and fresh code review. Bundle with Run coverage changes in minor release 0.93.0, merge/push, local update and registry PR. Do not execute screenshot command. Success is both features visible/configurable with zero automatic shell submissions; verify on 2026-12-02.

## Independent check

Independent review found unsaved Normal preview could inherit saved Fast. Fixed with explicit instance-local duration per style and removed competing root duration overrides. Actual preview component browser test proves Normal and Slow under saved Fast; rendered tests cover existing/new overlays, direction/stroke/white/custom color clear and reduced motion. White sidebar setting changes only Starting/Working. Applied, not rechecked by reviewer.

## Changes made

Implemented five variants, speed/direction/stroke/custom-color controls, White tint, reset, shared preview and explicit white sidebar dot/ring choice. Existing defaults retained. Targeted 49 tests pass before final combined suite. Typecheck waits for in-progress auto-fix files; no release yet. Source reference code is not executed.

## Open questions

None; delegated execution.

## Final verification

Combined release 0.93.0: npm run typecheck and git diff --check pass. Full Morphise suite with explicit UI runtime and Playwright: 213 files passed, 3 skipped; 1,588 tests passed, 24 skipped; 24.11 seconds. Native-device, real PR watcher prompts/notifications and installed-shell execution of newly added interpreters were not performed; only synthetic commands and stubbed vendor/agent boundaries were used for new behavior. Runtime-only audit reports zero findings; full development audit reports five existing tooling findings, not changed by automatic fixes. Root manifest minimum is Paseo >=0.18.2; SDK 0.18.2 typecheck passes. Plans retained.
