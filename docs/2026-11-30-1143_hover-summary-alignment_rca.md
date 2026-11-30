# Hover summary alignment

The hover card reused RuntimeStrip's compact row presentation, which sets 10 px right-aligned text. Surrounding summary facts use the theme's meta typography and left alignment. [verified: client/sidebar-runtime.tsx; client/sidebar-view.tsx]

RuntimeStrip now accepts an explicit summary presentation. The hover card uses left-aligned theme meta text and an Agent runtime label; rows keep their compact right-aligned presentation. No runtime calculation, information or settings changed.

Browser regression asserts left alignment and equal font size with the adjacent summary text. Typecheck and targeted browser test pass. Fresh live-desktop visual capture not performed. Rollback: install v0.89.4.
