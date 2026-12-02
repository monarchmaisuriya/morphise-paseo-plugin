# Chat loaders independent of restyle

- Date: 2026-12-03 01:06
- Status: fix verified locally, delivery pending.

## Root cause and impact

Loader customization had been presented outside Restyle settings, but the live overlay was still created only by tagParts inside restyleNative. Color/speed/direction/stroke/custom publication was also gated on nativeStyle=design. A gallery could animate while the actual chat retained Paseo dots. Scope: desktop/web chat working indicator; no stored data loss. [verified: pre-fix client/polish/web/restyle.ts:201-214; client/polish/web/parts.ts:279-285; client/polish/web.register.ts:47-51]

## Hypotheses

| Theory | Evidence | Result |
| --- | --- | --- |
| Restyle-only lifecycle prevents live overlay | Overlay creation occurs only in enabled restyle path | Confirmed by source and standalone installer fixture |
| Gallery selection does not persist | Existing profile draft setter and root loader fields exist | Not the identified generator |
| New installer observer loops | Browser test timed out | Ruled out as test failure cause: diagnostic showed existing overlay hidden by zero-height synthetic box; explicit host-sized fixture passed |

## Structural fix

client/polish/web/loaders.ts owns live overlay insertion, independent CSS and cleanup. Root loader choices no longer depend on restyle. Restyle-specific window/icons/typography remain gated. Shared loader rules supply both preview and live variants. Center dot ring adds an explicit 6px center and rotating partial ring, with White through existing color selection. Restyle code no longer owns overlay creation.

Recurrence test: no for the original lifecycle coupling. The installer is registered independently of restyle, and a browser fixture exercises native-style colors/padding with restyle=false.

## Verification and detection gap

The previous tests exercised rendered gallery tiles and restyle CSS separately; neither required a live indicator with restyle off. New client/polish/web/loaders.installer.browser.test.ts checks actual installer, white ring/center, selected speed, reduced motion, no unrelated color/padding change and overlay cleanup. Pass. Preference tests cover restyle-independent customization. Full combined suite: 1,599 passed, 24 skipped; typecheck and whitespace pass before final documentation/version edits.

Limits: synthetic host DOM, not native mobile; host structure can change and invalidate selectors. No claim of native phone loader replacement. No need to enable Restyle or change the selected theme.

## Prevention and follow-up

- Keep live-installer test alongside visual tile tests; implementation owner is the loader module.
- Release verification must rerun after final source changes. Native devices remain outside the desktop/web loader contract.
- Test process deviation: the independent installer was implemented before a behavioral red run; initial browser failures were fixture/time-limit problems, not proof of the original defect. No red-before-green claim for that path. Source causal trace and positive invariant test supply the recorded evidence.
