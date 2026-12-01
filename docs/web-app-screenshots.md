# Web app screenshots (Task 13 pass)

Images stay out of git. They were captured to the session scratchpad:

- before: `/private/tmp/claude-501/-Users-erenkara-Desktop-ai-projects-handshake/6e89ad2d-0dfc-4ff0-86e7-d80b28d9ae9e/scratchpad/before/`
- after: `/private/tmp/claude-501/-Users-erenkara-Desktop-ai-projects-handshake/6e89ad2d-0dfc-4ff0-86e7-d80b28d9ae9e/scratchpad/after/`
- after fix round 1: `/private/tmp/claude-501/-Users-erenkara-Desktop-ai-projects-handshake/6e89ad2d-0dfc-4ff0-86e7-d80b28d9ae9e/scratchpad/after2/`

Each folder holds `<route>-light.png`, `<route>-dark.png`, `<route>-375.png` and `report.json` (overflow, console and network problems, keyboard walks).

## How to reproduce

1. `cd web && npm run build`
2. `uv run python web/scripts/build_demo.py <demo dir outside the repo> [runs.jsonl]`. This writes synthetic experiments from the engine's models (`SweepMeta`, `RunRecord`), plus `<demo dir>/shots.json`, the route and keyboard-walk config. Pass a recorded runs.jsonl to add it as one more experiment.
3. `uv run handshake web --no-open --data-dir <demo dir> --port 8770` needs no API key. Then run `uv run python web/scripts/build_demo.py <demo dir> --running-only`: start-up marks `running` experiments as interrupted, so the running one is written afterwards.
4. `node web/scripts/screenshots.mjs <demo dir>/shots.json <out dir>`. Chrome comes from `CHROME_PATH` or the default macOS path. The script exits with 1 on horizontal overflow at 375 px, a console error or warning, an uncaught exception, a failed request, an HTTP error status the route does not list in `allowHttp`, a keyboard walk that misses its target, or a focus stop without a visible ring. Walks name their targets (`{"tabTo": "Continue"}`, `{"expect": "Check the plan and start"}`) instead of counting Tabs, so they do not depend on how many models the machine lists.

Routes captured (17 in the first pass, 16 in fix round 1 where the recorded-runs replay was dropped; three variants each): home, new-1, new-2, new-3 (steps of the start flow), experiments, running (seeded `running`), results (every outcome including protocol errors), results-large (108 negotiations, "Show more"), stopped, results-groq (the real Groq runs), replay-deal, replay-protocol, replay-groq, settings, not-found, experiment-missing (allowed 404), styleguide.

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

Fix round 1 (after review):

| Finding | Before | After |
|---|---|---|
| Destructive action led finished experiments | "How far it got" (100% bar, Delete experiment, empty Activity) sat above Results | Finished experiments open on Results. Stopped and interrupted ones keep the progress card with Resume. Delete sits in a flat "Manage this experiment" area after every negotiation; running experiments offer no Delete. |
| Embedding model offered as an AI | `mxbai-embed-large` listed as a selectable Ollama model | Ollama models whose name contains "embed" or whose family is bert or nomic-bert are left out |
| Unset key came back | `env -u GROQ_API_KEY` still reported the Groq key as configured, because litellm loaded the repo .env on import | The package defaults `LITELLM_MODE=PRODUCTION`; the status now reports `groq_key_configured: false` and the screenshots were taken without a key |
| One primary per screen not guarded | Only checked by eye | `routes.copy.test.tsx` asserts at most one primary button on every route and state, including /new steps 1 to 3 and finished, running and stopped experiments |

Left as they are (taste, or outside this pass): the completed stepper steps at 375 px show only a check mark; the replay chart leaves some space on the right at 375 px; the time estimates read sensibly (Quick try "about 1 to 2 minutes", Standard "about 10 to 20 minutes", Thorough "about 25 to 55 minutes" for one local AI).

## Programmatic checks (after)

- Overflow at 375 px: `scrollWidth <= innerWidth` on all 17 routes.
- Console: 0 errors, 0 warnings, 0 exceptions, 0 failed requests. The only HTTP error is the expected 404 on experiment-missing.
- Keyboard, start flow: skip link, brand, Home, Experiments, Settings, the 11 model cards (Space checks one; the ring sits on the card), Continue. Enter moves focus to the step heading "Choose how many negotiations". Then the radio group (arrow keys move the choice), More options, Back, Continue. Enter moves focus to "Check the plan and start". Then Name, Back, "Start the experiment" (not pressed). Every stop showed a visible focus ring.
- Keyboard, replay: skip link, brand, nav, New experiment, Back to the experiment, Start over, Previous turn, Play, Next turn. Enter steps forward. Play and Pause toggle. Arrow keys step. Show the offers as a table, then the scrollable table region. Every stop showed a visible focus ring.
- Contrast: `src/styles/contrast.test.ts` derives the pairs from token names and checks them in both themes. Any unclassified colour token fails the test.
