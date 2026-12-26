# RepoHealth — DESIGN.md

Design system for RepoHealth, written so any AI agent (or human) can
extend the site without drifting. Source of truth in code:
`assets/css/styles.css` (`:root` tokens) and `assets/js/motion.js`.

## Direction

Cinematic dark product site, Mobbin / Land-book quality bar: one giant
idea per screen (the health dial), huge display type, generous space,
real product data instead of decoration. Deep navy-black with a single
electric-lime accent. No gradients-as-decoration, no glassmorphism
stacks, no generic AI purple.

## Colour tokens

| Token | Value | Use |
|---|---|---|
| `--bg` | `#05080d` | page background (navy-black) |
| `--bg-2` | `#080d15` | bands, drawer |
| `--panel` / `--panel-2` | `#0a111c` / `#0d1624` | cards |
| `--line` / `--line-strong` | `rgba(226,238,255,.09/.18)` | hairlines |
| `--text` | `#f2f6ee` | primary text |
| `--muted` / `--faint` | `#93a2b5` / `#5f7089` | secondary / tertiary |
| `--lime` | `#c8f542` | the one accent: score, CTA, active state |
| `--on-lime` | `#131a02` | text on lime |
| `--amber` / `--red` / `--teal` | `#ffb02e` / `#ff5c47` / `#2dd4bf` | warn / fail / info only |

Rule: lime means "health / action". Status colours appear only for
pass-warn-fail semantics, never as decoration.

## Type

- Display: **Space Grotesk** 700, tight tracking (-0.03em), uppercase
  hero. Hero `clamp(3.3rem, 6.6vw, 5.9rem)`, section titles
  `clamp(2.6rem, 5.6vw, 4.6rem)`.
- Body: **Inter** 400–600, 16px / 1.6.
- Data/labels: **JetBrains Mono**, 11–13px, uppercase eyebrows with
  0.22em tracking. Numbers use tabular figures.

## Layout & components

- Max width 1240px, 28px gutters (20px mobile). Radius 20px panels,
  26px feature/bento cards, pill buttons.
- Bento showcase: one wide feature + 2×2 grid; each card is a real
  product surface (ledger, trend line, export preview), not stock art.
- Spotlight cards: pointer-tracked radial highlight (`--mx/--my`)
  on feature/panel/stat/formula cards. Subtle: lime at 7% alpha.
- Border beam: one tasteful use — the hero repo input. A conic
  highlight travels the pill border; pauses on focus-within.
- Animated headline: hero words blur-rise with stagger; the lime word
  carries a slow shine sweep. Dial chips pop in with overshoot.

## Motion

- Engine: **Anime.js v4** from CDN (`esm.sh/animejs@4`),
  loaded as a module in `assets/js/motion.js`. MIT licensed.
- CDN fallback: if the import fails, identical effects run on the Web
  Animations API. If the module itself fails, the inline reveal in
  `index.html` still shows everything. Content is never hostage to a CDN.
- Easing: `--ease: cubic-bezier(.22,1,.36,1)` (outExpo feel) for
  reveals; `outBack(1.7)` for chips; elastic spring on primary-button
  release. Reveals 850–950ms, stagger 90–120ms.
- `prefers-reduced-motion`: all of the above is skipped in JS and
  neutralised in CSS; content appears instantly.
- Pointer effects (spotlight, parallax, magnetic buttons) only on
  `(pointer: fine)` devices.

## Illustration

`assets/illustration.svg` is original artwork drawn for this project
(maintainer + health dial, brand colours), in the flat recolourable
spirit of unDraw and hand-drawn spirit of Open Peeps. No third-party
asset is reproduced, so no attribution is legally required; credit is
given anyway in the footer.

## Licence notes (checked 26 Dec 2026)

| Source | Licence | How used here |
|---|---|---|
| Anime.js | MIT | Loaded from CDN, credited |
| Magic UI | MIT | Pattern inspiration only (border beam, marquee) — original code |
| Motion Primitives | MIT | Pattern inspiration only (animated text) — original code |
| React Bits | MIT + Commons Clause | Pattern inspiration only (spotlight, shine text); no component code copied or redistributed |
| Aceternity UI | Own licence (free + paid tiers) | Pattern inspiration only (bento, spotlight); no component code copied |
| unDraw | Own licence, no attribution required | Style inspiration; original SVG |
| Open Peeps | CC0 | Style inspiration; original SVG |
| 3dicons | CC0 | Not used — flat SVG fits the dial better than 3D renders |

## Don'ts

- No second accent colour, no purple/blue gradients, no emoji icons.
- No fake stats: every number on the page is real (28 tests =
  17 JS + 11 Python, 5 API endpoints, 0 tokens/trackers).
- No motion that blocks reading; nothing loops except the marquee,
  live dot and border beam, all pausable/reduced-motion safe.
