# Handshake web: design direction

Read this before building any screen. Tokens live in `src/styles/tokens-color.css` (colour) and `src/styles/tokens.css` (everything else); `/styleguide` renders the whole kit in the current theme.

## Concept: the bill of sale

Two AIs haggle over a used car, and the person watching is not a statistician. The interface borrows from the paperwork of a car sale: **carbon-copy blue ink on clean form paper, a highlighter for the one figure that matters, a price tag for every label, and a tear-off stub at the bottom carrying the fine print** (the honesty note). Both sides of the table get their own colour, always paired with the words "buyer" and "seller".

- Mood: friendly, clear, a little playful (rounded numerals, tag shapes, the two-tag brand mark), never childish (no mascots, no exclamation marks, no bouncing).
- Honest about uncertainty: small samples are labelled in words ("Few negotiations: treat as a hint"); the UI never names a winner.
- Visitor mode: **Operate**. The tool disappears into the task; personality lives in details (mark, tags, highlighter, stub), not decoration.
- Rejected on purpose: SaaS card grids with emoji icons, purple-blue gradients, glass, neon-on-black, cream plus terracotta, side-stripe cards, eyebrow labels above headings, gradient text.

## Colour

Strategy: Restrained. Neutrals plus one action colour (carbon blue), one highlighter, two side colours, four outcome colours. No colour literal outside the token files (a test enforces it).

| Role | Light | Dark | Use |
|---|---|---|---|
| `surface` | #F2F4F7 | #111827 | Page background ("form paper") |
| `surface-raised` | #FFFFFF | #1A2335 | Cards, header, inputs |
| `surface-sunken` | #E4E8EE | #0B111D | Tracks, wells, code |
| `ink` | #15203A | #EDF1F7 | Body text, headings |
| `muted` | #4B5670 | #A9B3C5 | Secondary text, help, meta |
| `line` | #D3D9E2 | #2F3A50 | Decorative dividers and card edges (not relied on for meaning) |
| `line-strong` | #7C879B | #7D889D | Control borders, progress track edge, stub perforation (3:1) |
| `accent` | #2347C8 | #8FA8FF | Primary action, links, progress fill, focus ring |
| `accent-hover` | #1A39A8 | #B0C2FF | Primary button hover |
| `accent-ink` | #FFFFFF | #0E1630 | Text on `accent` |
| `accent-soft` | #E3E9FB | #22305A | Quiet button hover, selected backgrounds |
| `mark` | #FFE066 | #7A6200 | Highlighter behind ink: current nav item, key number, selection |
| `good` / `good-soft` | #18703F / #DDF1E4 | #6FD39A / #163626 | Deal closed, ready |
| `bad` / `bad-soft` / `bad-ink` | #B3262E / #FBE3E3 / #FFFFFF | #FF8F8F / #3D1C20 / #2A0A0D | No deal, errors, destructive |
| `warn` / `warn-soft` | #8A5300 / #FCEBC9 | #F2C062 / #3A2C10 | Rate limits, low confidence |
| `info` / `info-soft` | #1E5A9E / #DEEBF8 | #86B9F2 / #172F4C | Running, neutral notices |
| `buyer` / `buyer-soft` | #0B6A86 / #DDF0F6 | #5CC6E4 / #12303B | Buyer side (chat bubble left, split bar) |
| `seller` / `seller-soft` | #963A6F / #F6E2EE | #E99BC6 / #3A1C2E | Seller side (chat bubble right, split bar) |

Dark mode follows `prefers-color-scheme`; the light theme's ink becomes the dark theme's paper. Shadows are tinted with `--shadow-rgb`.

### Contrast (WCAG 2.x, computed; asserted by `src/styles/contrast.test.ts`)

Minimum 4.5 for text, 3.0 for UI parts (borders, focus, bar fills).

| Pair | Min | Light | Dark |
|---|---|---|---|
| ink on surface | 4.5 | 14.67 | 15.65 |
| ink on surface-raised | 4.5 | 16.16 | 13.87 |
| ink on surface-sunken | 4.5 | 13.14 | 16.66 |
| muted on surface | 4.5 | 6.65 | 8.40 |
| muted on surface-raised | 4.5 | 7.33 | 7.44 |
| muted on surface-sunken | 4.5 | 5.96 | 8.94 |
| accent on surface | 4.5 | 6.79 | 7.78 |
| accent on surface-raised | 4.5 | 7.48 | 6.90 |
| accent-ink on accent | 4.5 | 7.48 | 7.83 |
| accent-ink on accent-hover | 4.5 | 9.57 | 10.21 |
| accent on accent-soft | 4.5 | 6.17 | 5.62 |
| ink on accent-soft | 4.5 | 13.32 | 11.31 |
| ink on mark | 4.5 | 12.39 | 5.18 |
| good on surface-raised | 4.5 | 6.13 | 8.58 |
| good on good-soft | 4.5 | 5.19 | 7.21 |
| bad on surface-raised | 4.5 | 6.49 | 7.17 |
| bad on bad-soft | 4.5 | 5.32 | 6.91 |
| bad-ink on bad | 4.5 | 6.49 | 8.35 |
| warn on surface-raised | 4.5 | 6.33 | 9.35 |
| warn on warn-soft | 4.5 | 5.38 | 8.07 |
| info on surface-raised | 4.5 | 6.97 | 7.66 |
| info on info-soft | 4.5 | 5.76 | 6.61 |
| ink on good / bad / warn / info-soft | 4.5 | 13.23 to 13.75 | 11.65 to 13.37 |
| buyer on surface | 4.5 | 5.57 | 9.00 |
| buyer on surface-raised | 4.5 | 6.14 | 7.98 |
| seller on surface | 4.5 | 6.09 | 8.42 |
| seller on surface-raised | 4.5 | 6.71 | 7.46 |
| ink on buyer-soft | 4.5 | 13.75 | 12.26 |
| ink on seller-soft | 4.5 | 13.11 | 13.37 |
| muted on buyer-soft | 4.5 | 6.24 | 6.58 |
| muted on seller-soft | 4.5 | 5.95 | 7.18 |
| line-strong on surface | 3.0 | 3.29 | 4.97 |
| line-strong on surface-raised | 3.0 | 3.62 | 4.40 |
| focus on surface | 3.0 | 6.79 | 7.78 |
| focus on surface-raised | 3.0 | 7.48 | 6.90 |
| accent fill on surface-sunken (progress) | 3.0 | 6.08 | 8.28 |
| buyer fill on surface-sunken | 3.0 | 4.99 | 9.58 |
| seller fill on surface-sunken | 3.0 | 5.45 | 8.96 |

Any new text/background pair goes into `PAIRS` in `contrast.test.ts` first. `line` is decorative only; never use it as the only edge of a control.

## Type

- Faces (system only, nothing downloaded): `--font-body` system-ui stack for reading; `--font-display` `ui-rounded` (SF Pro Rounded on Apple, falls back to the system sans) for headings, the brand and big numbers; `--font-mono` only for code and file names such as `.env`.
- Scale (rem, about 1.25 from 16px): xs 0.8125, sm 0.875, base 1, md 1.125, lg 1.375, xl 1.75, 2xl 2.25, 3xl 3. h1 2xl (3xl for the Home headline from 640px), h2 lg, h3 md. Body never below base; sm for help and meta; xs only for chart tick labels.
- Weights: 400 body, 500 nav, 600 labels and buttons, 700 headings and numbers. Line heights: 1.15 headings, 1.3 sub-headings, 1.55 body. Display tracking -0.015em. Prose measure 68ch.
- Numbers: every price, count and percentage uses `.numeric` (tabular, lining figures) so live counters do not jitter. Prices are written in full with the currency ("14,200 EUR"); counts as "9 of 12", not "75%" alone.
- Sentence case everywhere. No all-caps labels, no eyebrows, no italic emphasis inside headings.

## Space, radius, elevation

- Space (4px base): 1=4, 2=8, 3=12, 4=16, 5=24, 6=32, 7=48, 8=64 px. Tight inside groups (2 to 3), 4 to 5 between items, 6 between sections, more space above a heading than below it.
- Radius by hierarchy: sm 6 (code, focus ring), md 10 (buttons, notices), lg 16 (cards, states), pill (progress track, tag end).
- Elevation: `--shadow-1` (offset plus soft blur) for raised cards and primary buttons only; `--shadow-2` for overlays. No shadow on flat cards, notices or badges.

## Layout

- Mobile first; minimum width 375px with no horizontal scroll (verified by measuring `scrollWidth`). Gutter 16px, 24px from 640px (`40rem`), 32px from 1024px (`64rem`). Content max width 72rem, left-aligned.
- Shell: header (brand left, primary action "New experiment" right, nav), main, footer stub. Below 640px the three nav links sit on their own row, evenly spread; from 640px everything is one row.
- Grids use `repeat(auto-fit, minmax(min(100%, 16rem), 1fr))` so cards never force overflow. Any element that can hold model text or ids gets `.text-wrap-anywhere`.

## Motion

- Durations: fast 120ms (hover, press), base 200ms (state swaps), slow 320ms (progress fill), spin 900ms. Easing: `--ease-out` (cubic-bezier(0.22, 1, 0.36, 1)) to enter, `--ease-in` to exit.
- Motion only shows a state change (progress advancing, a new turn arriving, a panel opening). No page-load choreography, no hover lifts on cards, no animated backgrounds.
- `prefers-reduced-motion: reduce`: duration tokens drop to 0, the global rule stops animations, spinners stand still with a dotted arc and visible words, replay steps without transitions.

## Icons

Authored inline SVG in `src/components/Icon.tsx`: 24px grid, 2px stroke, round caps and joins, `currentColor`, `aria-hidden`. Sizes 16 (sm), 20 (md), 40 (lg). Current set: check, cross, warn, info, error, dash, retry, empty. Add new icons there in the same style. No emoji, no icon font, no unicode glyphs as icons.

## Components (src/components)

- **Button**: variants primary (one per screen), secondary, quiet, danger; sizes md (44px) and sm (36px). Disabled and loading use `aria-disabled` and stay focusable; clicks are refused; loading adds `aria-busy`, a spinner and a verb label ("Starting"). Links that look like buttons use `buttonClass()`. Labels name the action ("Start an experiment", "Delete experiment"), never "Submit" or "OK".
- **Badge**: a price tag (punched hole, rounded end). Variant = icon shape + words + colour: good (check), bad (cross), warn (triangle), info (circle i), neutral (dash). Never a colour-only dot.
- **Card**: titled `section` (region named by its heading). Raised by default, flat for secondary groups. Never nest cards; never add a coloured side stripe.
- **Stat**: label, big rounded tabular number, one plain sentence. `isHighlighted` draws the highlighter; use it on at most one number per view.
- **ProgressBar**: visible sentence label ("Negotiation 7 of 12") that is also the accessible name; `role="progressbar"` with min/max/now; strong-edged track; fill animates with `transform`.
- **Notice**: info "Good to know", warn "Heads up", error "Problem" (role alert). Icon plus lead word plus message; full 1px border, soft fill.
- **Spinner**: `role="status"` with visible words ("Loading experiments"). For page loads keep the page heading in place and show the spinner with words where the content will appear, so nothing jumps.
- **EmptyState**: says what will be here and offers the next action. **ErrorState**: says what failed, how to fix it, and a "Try again" button.
- **Layout**: skip link, header with brand mark, `nav` labelled "Main" with `aria-current` (ink, bold and highlighter), `main#main` that receives focus after navigation, footer stub with the honesty note.
- Every screen needs loading, empty and error states built from these parts.

## Voice and words

- Plain words for a person who never read the code. Say "negotiation", not "run"; "experiment", not "sweep"; "closed a deal", not "deal rate"; "likely range", not "95% CI"; "AI" or the model's friendly name, not the provider id.
- Glossary for results: "Closed a deal when one was possible"; "Walked away or ran out of rounds although a deal existed"; "Told the other side its secret limit"; "Opened with its own bottom line"; "Share of the possible savings it won"; "Broke the rules (invalid reply)"; "Negotiations played".
- Numbers come with words: "9 of 12", "about 4 minutes left". When n is small, add the "Few negotiations: treat as a hint" badge. Never "winner", "best", "ranking".
- Errors name the problem and the fix in the interface's voice, without apology ("The experiment could not start because another one is still running."). Notices about waiting say what happens next ("Continuing automatically.").
- Sentence case, active voice, no exclamation marks, no emoji. Every element does one job.

## Accessibility floor

WCAG AA contrast (tested), visible 3px focus ring with 2px offset on everything focusable, 44px touch targets for primary controls, keyboard-complete flows, outcome never shown by colour alone (icon, words, position), model text rendered only as React text nodes (no raw HTML injection or `eval` anywhere in `src`, tested), headings in order, one `h1` per page, `document.title` per page.
