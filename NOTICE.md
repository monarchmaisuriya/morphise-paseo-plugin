# Third-party notices

Morphise includes code ported from the following Paseo plugins. The Swarm Team port is attributed by directory.

## Smooth Scroll

The chat scrolling behavior in `client/polish/web/smooth-scroll.ts` adapts [Smooth Scroll](https://github.com/joonheeu/paseo-plugin-collection/tree/e621ca1256cdf6a3f8f565eb97573e900778322e/smooth-scroll) under [Apache-2.0](third-party/smooth-scroll/LICENSE). Morphise uses typed DOM handlers, pane-local state, scoped observation and reversible installation.

## Mute inactive browsers

`client/polish/web/browser-audio.ts` adapts [Mute inactive browsers](https://github.com/kueronya/paseo-plugin-mute-inactive-browsers/tree/b8c3da724a41e968d5fcd0d54b36ff8f26e062bd) under its [MIT license](third-party/mute-inactive-browsers/LICENSE). Morphise uses profile preferences instead of standalone storage.

## Swarm Team

The code under `client/team/`, `server/team/`, `shared/team/` and `tests/team/` adapts [Paseo Swarm Team 0.3.0](https://github.com/JerryLiu369/paseo-swarm-team/tree/b3af43aa76d7429cf43689420863717b969b4876). The [MIT notice](third-party/swarm-team/LICENSE) and its [Antigravity Swarm notice](third-party/swarm-team/paseo-antigravity-swarm.txt) cover these directories. Morphise isolates team data, limits worker launches, and makes external discovery optional.

## Feature inspiration (not incorporated code)

Activities History search and per-turn outputs were inspired by [Thread Map](https://github.com/howoneai/paseo-thread-map/tree/ed8c9b5824ce2dc6d1fee632ead1be6d5ca8ff1d) by howoneai. Morphise reuses its own stored turn summaries and reply reader.

Chat Finder was inspired by [Paseo Chat Finder](https://github.com/akikuno/paseo-chat-finder/tree/v0.1.2) by akikuno. Morphise implements its own bounded, read-only search against the connected host.

The Workspace Sessions panel, sticky prompts, sent-message protection, Archive & new, and workspace questions were inspired by [Paseo Toolkit](https://github.com/lyhu/paseo-plugin-toolkit/tree/866e94acaec8dec74a27b745eba156b70f892ced) by lyhu. Morphise uses its own layout and controls, each workspace’s recent local chat history, and Paseo’s native `/clear` command.

The MCP server manager was independently implemented with feature inspiration from [MCP Switchboard](https://github.com/john-lo7798/paseo-mcp-switchboard), inspected at commit `1f6c57c73c9189a379e2f5bb05c5cc52aadf937f`. No source, assets, tests or prompt templates from that project are included.

Morphise's Quick Chat was independently implemented. Its project-free conversation and later project-handoff workflow was inspired by [Quick Chat](https://github.com/5h0ov/paseo-quick-chat) by Shuvadipta Das (@5h0ov). The reference project's source is MIT-licensed, with Copyright (c) 2026 Shuvadipta Das; no code, assets, tests or prompt templates from that plugin are included in Morphise. This credit does not place independently written Morphise code under the reference project's license.

Morphise's phone notifications (`server/phone-notify.ts`, `shared/phone-notify.ts`) were independently implemented from the public description of [Phone notify](https://github.com/opennavo/paseo-phone-notify) by opennavo (commit 316cf990ace20bd5f87b67835e67b0a163a8eba7) and from Paseo's own push code (`packages/server/src/server/push/`, Apache-2.0). That plugin publishes no licence, so no code, text or assets from it are included in Morphise.

The Quick Chat interface refinements and device preferences reuse Morphise's existing components and Paseo-provided runtime APIs. Its native provider artwork is incorporated as described below; it adds no executable dependency.

## Tweaks

`client/polish/web/tweaks.ts` and `client/polish/web/image-paste.ts` adapt the terminal appearance and image filename behavior from [Tweaks](https://github.com/hooweiwei/tweaks/tree/656db3b2b0d6f090c64eddc6ae13ab11b8b1acf2) by hooweiwei. Morphise uses its own settings, limits the border rules, and checks that the original composer is still focused before inserting a filename. [MIT license](third-party/tweaks/LICENSE).

## Cursor Dark palette

`shared/cursor-theme.ts` maps neutral UI colors and the blue button accent from [cedricverlinden.cursor-dark](https://github.com/CedricVerlinden/cursor-dark), version 2.2.0, `themes/cursor-dark.json`, linked through [VS Code Themes](https://vscodethemes.com/e/cedricverlinden.cursor-dark/cursor-dark). Translucent colors are flattened onto the panel background; secondary text is lifted to maintain readable contrast in Morphise's shared roles. This is a role mapping, not an exact editor or syntax-theme reproduction. Original Cursor visual design credit remains with the Cursor team, as stated by the upstream project. Copyright (c) 2025 Cédric Verlinden; MIT license included in [third-party/cursor-dark/LICENSE](third-party/cursor-dark/LICENSE).

## Paseo native provider artwork

`client/provider-icons.ts` adapts the SVG geometry from `packages/app/src/components/icons/{antigravity,claude,codex,copilot,kiro,minimax,omp,opencode,pi}-icon.tsx` in [getpaseo/paseo](https://github.com/getpaseo/paseo/tree/5afe6bd9aa7e8572eac29bc9105217f17fb4e828/packages/app/src/components/icons), pinned at commit `5afe6bd9aa7e8572eac29bc9105217f17fb4e828`.

Copyright (c) 2025-present Mohamed Boudra. Licensed under Apache License 2.0; the full upstream license is included in [third-party/paseo/LICENSE](third-party/paseo/LICENSE). Modified by converting React Native JSX attributes to self-contained SVG XML, using currentColor and leaving output dimensions to the host renderer. Provider marks identify their respective products; no trademark rights or endorsement are claimed. Custom providers continue to use host-supplied artwork.

## Chat Polish

https://github.com/lthieu96/paseo-chat-polish (ported from commit 6b52cc2528426812c78ec8d2b547ffb8d158e542)

MIT License

Copyright (c) 2026 Hieu Le

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The optional icon sets are not part of Morphise: the daemon downloads them from npm the first time one is picked. Hugeicons (`@iconify-json/hugeicons`) is MIT; Untitled UI (`@untitledui/icons`) is under the Untitled UI licence.

## Quote

https://github.com/keefeere/paseo-quote (ported from commit f6484cb4047b7393d12e86b512d897ff548c4f76)

MIT License

Copyright (c) 2026 Chechulin Serhii

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Better Paseo

https://github.com/RoundRedDot/better-paseo (ported from commit d6c90498; conversation search matching from commit d4c85cca)

MIT License

Copyright (c) 2026 ABorakati

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Shell Yeah

https://github.com/stevecastaneda/paseo-plugins/tree/main/shell-yeah (ported from commit a41c885f702a4fa2201f4ffef8fb39a16db99bdc)

MIT License

Copyright (c) 2026 Steve Castaneda

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Project Groups

https://github.com/topar12/paseo-project-groups (ported from commit 8515d90)

MIT License

Copyright (c) 2026 topar12

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Harness Stats

https://github.com/kogekiplay/paseo-harness-stats (ported from commit 4e8fae9)

MIT License

Copyright (c) 2026 kogekiplay

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Activity

https://github.com/koinzhang/paseo-plugins/tree/main/activity (ported from commit 83a1c90878a6f4154cbc23ac860f7ed3437e69a9)

MIT License

Copyright (c) 2026 koinzhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## CC Switch

https://github.com/farion1231/cc-switch (via Harness Stats, which credits it)

Harness Stats' time-to-first-token reading from Codex and Claude Code logs follows CC Switch's log timing (`src-tauri/src/services/session_usage_codex.rs`, `session_usage.rs`), implemented independently in TypeScript; Morphise carries that code.

MIT License

Copyright (c) 2025 Jason Young

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Auto-fix

https://github.com/RoryDotGG/paseo-auto-fix (adapted from commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a)

The auto-fix modules and registration functions adapt the upstream contracts, event detection,
GitHub reads, watcher design, prompts and client surfaces. Adaptations add explicit consent,
durable attempt reservations, strict persistence failures, bounded settings, host-isolated client
state and approval-preserving prompts. No upstream assets are included.

MIT License

Copyright (c) 2026 RoryDotGG

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Packages Morphise installs or uses

These are not part of Morphise's code; each keeps its own licence.

- [pele](https://www.npmjs.com/package/pele) 1.7.0 (diagrams), MIT. Installed on the daemon by npm.
- [sharp](https://sharp.pixelplumbing.com) 0.35.5 (thumbnails), Apache-2.0. Installed on the daemon by npm, with its prebuilt [libvips](https://www.libvips.org), LGPL-3.0-or-later, and its WebAssembly build `@img/sharp-wasm32` 0.35.5 (Apache-2.0 AND LGPL-3.0-or-later AND MIT, with `@emnapi/runtime`, MIT), used where the native one cannot load (Paseo's macOS app).
- [node-pty](https://github.com/microsoft/node-pty), MIT. Morphise loads the copy Paseo ships for running commands in a terminal; it includes no copy of its own.
- [material-icon-theme](https://github.com/material-extensions/vscode-material-icon-theme) 5.41.0 (file and folder icons in the Files panel and file tabs), MIT, Copyright (c) 2025 Material Extensions. Installed on the daemon by npm; Morphise reads its `dist/material-icons.json` and `icons/*.svg` unchanged.
- The optional icon sets, downloaded from npm only when picked: Hugeicons (`@iconify-json/hugeicons`, MIT) and Untitled UI (`@untitledui/icons`, under the Untitled UI licence).
# Service marks

The GitHub and Jira SVG paths in `client/task-icons.tsx` come from Simple Icons,
commit `2890d4bd37a8a7262442a0d558325cd040217522`, distributed under CC0 1.0:
https://github.com/simple-icons/simple-icons/blob/2890d4bd37a8a7262442a0d558325cd040217522/LICENSE.md

Only presentation (theme-aware fill) is adapted. Trademark rights remain with the respective owners.

The site logos in `shared/link-icons.ts` come from Simple Icons 16.39.0 (npm package `simple-icons@16.39.0`), also CC0 1.0. They are drawn as single-colour masks in the link's colour; the shapes are unchanged.

The app rail's filled icons in `client/polish/web/rail-solid-icons.ts` are adapted from Lucide shapes (ISC License, Copyright (c) 2026 Lucide Icons and Contributors), filled in and with their inner detail cut out.

The globe, folder and file-type marks in `client/polish/web/link-icons.ts` are Lucide 1.7.0 shapes (`lucide-react@1.7.0`), ISC License, Copyright (c) 2026 Lucide Icons and Contributors: https://github.com/lucide-icons/lucide/blob/main/LICENSE. The shapes are unchanged.
CC0 legal text: https://creativecommons.org/publicdomain/zero/1.0/legalcode


## Branch Plus

https://github.com/finly/paseo-branch-plus (adapted from commit 21e71efb6b138d0514bb9c11cd74f5acdc495b65).

Branch discovery/eligibility and the Branch cleanup screen adapt the upstream design and Git command patterns. Its remembered-base feature was removed in 0.123.0. Adaptations add reviewed commit checks, protected branch names, symbolic-ref exclusion, visible read failures, restartable request ownership and Morphise settings discovery. No upstream media included.

MIT License

Copyright (c) 2026 finly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Workspace defaults

https://github.com/seeARMS/paseo-workspace-defaults (ported from commit 770980e143ac2ad1c3a7ad5ed1edbdf83fc7beef).

`shared/new-workspace-defaults.ts`, `server/new-workspace-defaults.ts`, `client/new-workspace-defaults.tsx` and their tests (Morphise's New workspace defaults) port the upstream New workspace defaults: primary-branch detection, per-project checkout preferences and their atomic per-project store. Adaptations: Morphise names for the feature, files and RPCs, storage under Morphise's plugin data folder, and Git run through Morphise's existing helper. No upstream media included.

MIT License

Copyright (c) 2026 Colin Armstrong

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Knock

https://github.com/PengDeng-Cyber/paseo-knock (ported from commit ecd7089f90779c55bce376e8b3b36450b3916810).

`server/agent-tree-notifications/notifier.ts` and `server/agent-tree-notifications/notifier.test.ts` (Morphise's Agent tree notifications) are the upstream notifier and its tests, unchanged apart from the test runner import and nesting. `server/agent-tree-notifications/register.ts` adapts the upstream hook wiring and adds Morphise's on/off host setting. No upstream media included.

MIT License

Copyright (c) 2026 Peng Deng

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Botwise status marks

The header counts in `client/section-status.tsx` and the reduced-motion handling in `client/status-spinner.tsx` are ported from Botwise, https://github.com/monarchmaisuriya/botwise-paseo-plugin (commit c7dfe6381a7d32663b77f10a193d8a6830678f87): the Bots section header in `client/bot-chats.tsx` (the order and look of the counts) and `client/status-indicator.tsx` (its reduced-motion handling). Botwise has the same author as Morphise. Adaptations: each count wears Morphise's own status spinner (`client/status-spinner.tsx`), the one its workspace and chat rows use; colours come from Morphise's status palette (`client/ui/hues.ts`); the marks are not separate accessibility images (each count carries its own label).

## Panel Split

https://github.com/donghakang/paseo-panel-split (commit 950526bade1312102949f3b606123272a3188e63) inspired Morphise's Workspace splits, the Command Center split actions in `client/pane-splits.ts`. That repository publishes no licence, so none of its code, text or media is used; the actions are written for Morphise on Paseo's public workspace layout API.

## Visual Replies

https://github.com/hansnow/paseo-visual-replies (npm `paseo-visual-replies@0.1.0`)

Three checks in the html_render layout check (`server/polish/pages/page-check.ts`) adapt Visual Replies' layout lint (`server/headless-chrome.ts`, `LAYOUT_LINT_EXPRESSION`): images that didn't load, charts or drawings laid out with no size, and a background on the page itself. Adaptations: they run inside Morphise's existing measuring script and report through its findings; the background check also looks at a lone wrapper and at any colour, not only solid black or white; mock-up pages are exempt from it.

MIT License

Copyright (c) 2026 hansnow

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Claude Artifacts

https://github.com/alt3rn4t0r/paseo-claude-artifacts (commit f71ee35747e4a63c521305a37b6bf3a3bed57a42)

Morphise's Claude Artifacts switch (`server/claude-artifacts.ts`, `shared/claude-artifacts.ts`) adapts that plugin's `agent.open.before` hook: it sets `CLAUDE_CODE_ARTIFACT=1` for Claude providers and leaves a value set elsewhere alone. Adaptations: off by default behind a Settings switch, and history reads are left alone.

MIT License

Copyright (c) 2026 Jan Kucera

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Project artifacts

https://github.com/wlecki/paseo-project-artifacts (commit 2e577bee3299931efdf6a51bb6723af24752e5d3)

`client/project-artifacts/`, `server/project-artifacts/` and `shared/project-artifacts/` are copied from that plugin's `client/`, `server/`, `shared/` and entry files. Changes: import paths, Paseo's API type taken from `@getpaseo/plugin/server`, icons from Morphise's kit, the settings screen id, its own panel replaced by a card in Morphise's Activities (`client/activities-artifacts.tsx`), and its hooks run only while the Project artifacts switch is on.

MIT License

Copyright (c) 2026 Wojciech Lecki

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Folder

https://github.com/jjayjackie/Folder (commit d5ef6fd05c77f30a179f75edc5242e72eab63dd5)

`client/folder/`, `server/folder/` and `shared/folder/` are copied from that plugin's entry files, `client/`, `server/` and `shared/`. Its changes are listed in `third-party/folder/README.md`. Its panels show only while the Folder switch is on.

MIT License

Copyright (c) 2026 jjayjackie

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## A2UI for Paseo

https://github.com/joehutchinson/paseo-a2ui (commit 82f3a2be3f3323ab701bb192ea002c7c64cbdda0)

`client/a2ui/`, `server/a2ui/` and `shared/a2ui/` are copied from that plugin's `client/`, `server/`, `shared/` and entry files, under the Apache License 2.0. Modifications: import paths, icons from Morphise's kit, and its hooks run only while the Agent UI cards switch is on. Each modified file says so in its first line. The full licence and the project's NOTICE file are in [third-party/a2ui/LICENSE](third-party/a2ui/LICENSE) and [third-party/a2ui/NOTICE](third-party/a2ui/NOTICE). The NOTICE reads:

paseo-a2ui
Copyright 2026 Joe Hutchinson

This product renders A2UI (https://a2ui.org), an Apache-2.0 project, and is a plugin for
Paseo (https://paseo.sh). It does not include their source code.

## Machine Cleaner

https://github.com/dutchakdev/paseo-plugin-machine-cleaner (v1.2.0, commit 62f34eded9088a0869cd40b2e1889606605e3329)

`server/machine-cleaner/`, `client/machine-cleaner/` and `shared/machine-cleaner/` are adapted from that plugin's `server/`, `client/`, `shared/`, entry files and tests. Modifications: import paths; RPC names (`machine-cleaner.*`) and the host settings id (`machine-cleaner`); registration as a Morphise screen, sidebar header row, Command Center item and a page in Settings > General (the settings page draws without its own scroll view or breadcrumb); icons from Morphise's kit; the screen is titled "Machine cleaner" and has no link to the upstream repository (this notice credits it); nothing is ticked for removal after a scan, where the original pre-ticked items it judged safe; the leftover-branch findings remain, alongside Morphise's own Branch cleanup.

MIT License

Copyright (c) 2026 dutchakdev

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Floating Islands

https://github.com/jeroenfrenken/paseo-islands (v0.1.3, ported from commit 9e61d4955405399a0941f6768a1cb01c5e0d09c8), listed at https://paseo.sh/plugins/jeroenfrenken/islands

`client/islands/`, `shared/islands/`, `server/islands/git.ts` and `server/islands/attachments.ts` are adapted from that plugin's `client/`, `shared/`, `server/` and entry files. Modifications: its floating header, separate panes and recent workspace buttons are left out, spacing also takes a custom size; the floating layout and the New workspace dialog are off by default, each with a switch in Settings > General > Islands, and while the dialog is off its actions, shortcuts, Command Center items and takeover of Paseo's New workspace are not registered; RPC names (`morphise.islands.*`), the device settings id (`islands`), storage keys, page attributes (`data-mi-*`) and the temporary folder for attached files; its two themes are left out; the layout fits Morphise's header spacing, Glass theme and sidebar, and stands down while the original plugin is installed and drawing; the dialog starts from a project's saved New workspace defaults.

MIT License

Copyright (c) 2026 Jeroen Frenken

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
