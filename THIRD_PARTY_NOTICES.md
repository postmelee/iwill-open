# Third-party materials

- `src/tokens.css` is copied (license header updated with permission) from [Pear](https://postmelee.github.io/pear/tokens.css), retrieved 2026-10-20. Copyright 2026 Pear contributors. MIT (separately authorized by the copyright holder). Its original copyright attribution is preserved. This project is distributed under MIT (separately authorized by the copyright holder); see LICENSE.
- `src/pear-components.css` is copied (license header updated with permission) from [Pear components.css](https://postmelee.github.io/pear/components.css). Shared shell, typography, navigation, controls and search styles are used directly. The homepage composition rules in `src/style.css` are adapted from [Pear style.css](https://postmelee.github.io/pear/style.css). Copyright 2026 Pear contributors, MIT (separately authorized by the copyright holder).
- Icons: Lucide React, ISC license, included through npm.
- Death Plan Switch was consulted for its documented check-in and escalation behavior. Its PHP code was not copied.
- About references are linked in the interface. No affiliation or endorsement is claimed.

## App icon

`public/favicon.svg` uses Lucide’s HeartHandshake paths with the iwill color.

ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Letter fonts and writing prompts

- Nanum Pen Script (나눔손글씨 펜), copyright NHN/NAVER, designed by Sandoll Communications. Unmodified font from https://github.com/google/fonts/tree/main/ofl/nanumpenscript. SIL OFL 1.1: bundled in `public/fonts/NanumPenScript-OFL.txt`.
- Caveat, copyright The Caveat Project Authors. Unmodified variable font from https://github.com/google/fonts/tree/main/ofl/caveat. SIL OFL 1.1: bundled in `public/fonts/Caveat-OFL.txt`.
- Fonts are self-hosted. OFL permits embedding and bundled redistribution with copyright/license notices; fonts are not sold on their own. Reserved font names must be respected for modifications. Generated documents do not inherit the font license.
- Writing starters are condensed, paraphrased writing guides based on the linked sources, not full reproductions or official translations. Stanford’s seven-step structure also follows the reference screenshot supplied for this task. Related resources are linked: Stanford Letter Project, Berkeley Greater Good in Action, StoryCorps Great Questions, YearCompass. No affiliation or endorsement. YearCompass's CC BY-NC-SA worksheet is not bundled or reproduced.

## Text to Handwriting rendering adaptation
- Source: https://github.com/saurabhdaware/text-to-handwriting
- Revision: `0f077858df0ec94ef8b05ced1f811317bac518bc`
- Copyright (c) 2020 Saurabh Daware; MIT. Full notice: `public/licenses/text-to-handwriting-MIT.txt`.
- `src/letter-renderer.ts` adapts the HTML-to-canvas conversion in `js/generate-images.mjs`. It uses html2canvas 1.4.1 instead of the upstream bundled release candidate. The original application is not embedded unchanged.
- iwill supplies its own measured Unicode pagination, fixed A4 dimensions, baseline-aligned rules, PNG export and local OFL fonts. Upstream sample text, fonts, analytics and global UI are not included.
- html2canvas: https://github.com/niklasvh/html2canvas (MIT); full notice: `public/licenses/html2canvas-MIT.txt`.

### Original notebook appearance
`src/letter-renderer.ts` also adapts the pink top/left margins and rule colors from upstream `css/index.css`, and the translucent black gradient from `js/utils/generate-utils.mjs`. The gradient angle is fixed for consistent exports; measured baseline alignment and A4 pagination remain iwill adaptations. Page numbers are omitted from the paper to match the original appearance.

### Homemade Apple
- Unmodified font: https://github.com/google/fonts/tree/main/apache/homemadeapple
- Apache License 2.0 (separate from the application's MIT license and the other fonts' OFL licenses).
- Font: `public/fonts/HomemadeApple.ttf`; complete license: `public/fonts/HomemadeApple-LICENSE.txt`.
- Used as the original-style Latin handwriting font, with Nanum Pen Script fallback for Korean.

- Blog index and article styles in `src/style.css` reuse Pear style.css (retrieved 2026-10-21), Copyright 2026 Pear contributors, MIT (separately authorized by the copyright holder).

## Pear permission for this project
On 2026-10-21, Taegyu Lee confirmed ownership of all Pear tokens, component CSS and blog styles used here, and explicitly authorized their use in iwill under MIT. The upstream Pear project and previously issued GPL licenses are unchanged. This permission applies only to the owned code reused here, not third-party dependencies.

## Editorial content
Third-party music, trademarks and linked works remain with their owners. Song lyrics and the original personal essay are omitted.
