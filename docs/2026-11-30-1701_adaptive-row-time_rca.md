# Adaptive row trailing content

## Cause

The multi-line workspace row placed age, runtime and reminder in one shared trailing column with minWidth 52. Its widest child reduced the content width on every line, even where the trailing value was shorter. [verified: client/sidebar-view.tsx, pre-change time block]

## Fix

Each line now owns its trailing label and an 8 px gap. Title age does not reserve runtime width; metadata does not reserve either unless it has a reminder. All enabled fields remain. One-line rows preserve their original trailing timestamp. Hover actions remain siblings and existing height-stability tests remain in place.

## Verification

Browser geometry checks prove title width exceeds preview width when age is shorter than runtime, and content ends 8 px before age. Existing reminder/runtime/Git alignment, narrow-width, hover and metadata assertions pass. Fresh live-desktop capture remains unverified. No settings or data migration. Rollback: v0.90.0.
