# Web app screenshots (Task 13 pass)

Images stay out of git. They were captured to the session scratchpad:

- before: `/private/tmp/claude-501/-Users-erenkara-Desktop-ai-projects-handshake/6e89ad2d-0dfc-4ff0-86e7-d80b28d9ae9e/scratchpad/before/`
- after: `/private/tmp/claude-501/-Users-erenkara-Desktop-ai-projects-handshake/6e89ad2d-0dfc-4ff0-86e7-d80b28d9ae9e/scratchpad/after/`

Each folder holds `<route>-light.png`, `<route>-dark.png`, `<route>-375.png` and `report.json` (overflow, console and network problems, keyboard walks).

## How to reproduce

1. `cd web && npm run build`
2. Make a demo data dir outside the repo. Each experiment is `sweeps/<12 hex id>/sweep.json` plus `runs.jsonl` written from the engine's models (`SweepMeta`, `RunRecord`).
3. `uv run handshake web --no-open --data-dir <demo dir> --port 8770`. The server marks `running` experiments as interrupted at start-up, so write the seeded running one after it starts.
4. `node web/scripts/screenshots.mjs <config.json> <out dir>`. The config format is in the script header. Chrome comes from `CHROME_PATH` or the default macOS path. The script exits with 1 on horizontal overflow at 375 px, a console error or warning, an uncaught exception, a failed request, or an HTTP error status the route does not list in `allowHttp`.

Routes captured (17, three variants each): home, new-1, new-2, new-3 (steps of the start flow), experiments, running (seeded `running`), results (every outcome including protocol errors), results-large (108 negotiations, "Show more"), stopped, results-groq (the real Groq runs), replay-deal, replay-protocol, replay-groq, settings, not-found, experiment-missing (allowed 404), styleguide.

## Findings and changes

| Finding | Before | After |
|---|---|---|
| Two primary buttons per screen | Header "New experiment" was primary and also showed on /new, linking to itself | Header action is secondary and hidden on /new |
| Dark highlighter | `mark` #7A6200 read as muddy olive behind the nav item, the review number and replay prices | #94600A amber (ink on it 4.71:1) |
| Light highlighter faint on paper | #FFE066 at 1.18:1 against `surface` | #FFD43B at 1.29:1 (decorative; current page is also bold ink) |
| Control edge on sunken wells | Deriving pairs found `line-strong` on `surface-sunken` at 2.95:1 (light) | `line-strong` #768197 at 3.19:1 |
| Footer wording | "...not a ranking of AI models." (forbidden word) | "These results describe the negotiations that were run. They do not say which AI is stronger." |
| "sweep" in interface text | StartFlow busy notice and API error details | "experiment" everywhere; a test checks the whole page, header and footer included, on every route |
| ErrorState announcement | `role="alert"` also wrapped the retry button | Only the words sit in the alert |
| Focus after the last "Show N more" | Fell to `body` | Moves to the first newly revealed negotiation |
| Focus to `main` on first load in dev | StrictMode double effects defeated the "skip first render" flag | Tracks the shown path |

Left as they are (taste, or outside this pass): on completed experiments the "How far it got" card with Delete sits above Results; the completed stepper steps at 375 px show only a check mark; the replay chart leaves some space on the right at 375 px; the time estimates read sensibly (Quick try "about 1 to 2 minutes", Standard "about 10 to 20 minutes", Thorough "about 25 to 55 minutes" for one local AI).

## Programmatic checks (after)

- Overflow at 375 px: `scrollWidth <= innerWidth` on all 17 routes.
- Console: 0 errors, 0 warnings, 0 exceptions, 0 failed requests. The only HTTP error is the expected 404 on experiment-missing.
- Keyboard, start flow: skip link, brand, Home, Experiments, Settings, the 11 model cards (Space checks one; the ring sits on the card), Continue. Enter moves focus to the step heading "Choose how many negotiations". Then the radio group (arrow keys move the choice), More options, Back, Continue. Enter moves focus to "Check the plan and start". Then Name, Back, "Start the experiment" (not pressed). Every stop showed a visible focus ring.
- Keyboard, replay: skip link, brand, nav, New experiment, Back to the experiment, Start over, Previous turn, Play, Next turn. Enter steps forward. Play and Pause toggle. Arrow keys step. Show the offers as a table, then the scrollable table region. Every stop showed a visible focus ring.
- Contrast: `src/styles/contrast.test.ts` derives the pairs from token names and checks them in both themes. Any unclassified colour token fails the test.
