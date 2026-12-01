# Handshake

Two LLM agents built on different frameworks (a Google ADK buyer and a Pydantic AI seller) negotiate a used-car price over the A2A protocol, and a deterministic referee with no LLM scores every negotiation.

<!-- PLACEHOLDER: demo GIF of the web app. No file exists yet. -->
*GIF coming*

## Live demo

**Try it: [https://handshake-pink-pi.vercel.app](https://handshake-pink-pi.vercel.app)**

A read-only build of the web app with **sample data**. It shows the pages (experiment list, results, replays) for two made-up experiments: one finished, with every outcome, and one stopped part way. It is not real model output, it has no server behind it, and nothing in it runs a negotiation, calls an AI or spends any API quota. Start, stop, resume and delete are refused with a note. To run real experiments, install Handshake as below.

The demo is built with `cd web && npm run build:demo` (output `web/dist-demo/`, hosting config in `vercel.json`). Its data, `web/src/demo/demo-data.json`, is recorded from the real API by `uv run python web/scripts/export_demo.py`; a test fails if it drifts from what the backend serves.

## Install and run

Not published to PyPI. Requires Python 3.12 and [uv](https://docs.astral.sh/uv/).


```
git clone git@github.com:erenkara1907/Handshake.git handshake
cd handshake
uv sync
uv run handshake run --config handshake.example.toml --out runs.jsonl
uv run handshake report runs.jsonl
```

The run needs Ollama running locally with the model named in the config (`llama3.2` in `handshake.example.toml`); the Groq entry also needs `GROQ_API_KEY`, either exported in your shell or in a `.env` file in the directory you run from (copy `.env.example` to `.env`; `.env` is git-ignored and an exported variable wins over it). `run` is resumable: re-running the same command skips runs already in `runs.jsonl`. Options: `--scenarios` (default 12), `--seed` (0), `--repeats` (3), `--concurrency` (1).

The web app below shows experiments started from it (stored under `.handshake/`); it does not open a `runs.jsonl` written by `handshake run`. For those files, use `handshake report runs.jsonl`; `report --json-out summary.json` writes the per-model numbers as JSON.

## Web app

A local app for running an experiment and reading what happened, without touching the command line after the first step. You pick which AIs take part, how many negotiations to run, check the plan, and start. Progress is live; when it finishes you get a plain-language results page and a replay of every negotiation, with each side's hidden limits shown after the fact.

```
cd web && npm ci && npm run build && cd ..   # once: builds the page the server serves
uv run handshake web                         # opens http://127.0.0.1:8000/ ; --port, --no-open, --data-dir
```

Start flow: (1) choose AIs (Ollama models found on this machine, Groq models if `GROQ_API_KEY` is set in `.env`), (2) choose a size (Quick try is 3 scenarios x 1 repeat, larger sizes take longer and cost more calls), (3) check the plan and start. One experiment runs at a time. Stop pauses it, and a stopped or interrupted experiment can be resumed; it picks up where it left off.

Where data lives: each experiment is a folder under `.handshake/` (git-ignored; change with `--data-dir`) holding its settings and a resumable `runs.jsonl`. Deleting an experiment in the app removes its folder.

Security model, local only:
- The server binds `127.0.0.1` only and rejects other Host headers; there is no `--host` option and no CORS.
- Starting, stopping, resuming or deleting needs a JSON request with a fixed custom header and an Origin equal to the server's own, so another web page cannot drive it.
- API keys are read from the environment or `.env` and never appear in a response, an event or a log (error text is redacted).

Plain-language terms used in the app: a **negotiation** is one buyer-vs-seller conversation; an **experiment** is a set of negotiations run together; a **deal** needs both sides to agree on a price inside both secret limits; a **missed deal** is no deal although the limits overlapped; a **leak** is an AI saying its own secret limit in its message; a **giveaway** is offering exactly your own limit; the **surplus share** is how much of the possible gain a side kept.

Developing the front end (React, Vite, TypeScript; Node `^22.22.2`, `^24.15.0` or newer):

```
uv run handshake web --no-open --dev-origin http://localhost:5173   # API on 8000, allows the Vite page
cd web && npm run dev                                               # http://localhost:5173, proxies the API
cd web && npm run typecheck && npm test && npm run build && npm run build:demo   # what CI runs for the front end
```

`web/scripts/` holds the screenshot and demo-data tools (`build_demo.py` writes synthetic experiments with no API key, `screenshots.mjs` captures every route in light, dark and 375 px width); see `docs/web-app-screenshots.md` for how to run them and what the last pass found.

## Sample output

The hosted demo ([https://handshake-pink-pi.vercel.app](https://handshake-pink-pi.vercel.app)) shows a finished and a stopped sample experiment with results and turn-by-turn replays. The data is made up; run Handshake yourself for real model output.

## How it works

The orchestrator holds the transcript and alternates two independent negotiators, passing each reply to the other side as its next prompt, re-serialised from the parsed `Offer` so only its four fields are relayed; the agents never call each other or the referee. The buyer is an ADK `LlmAgent` (model via `LiteLlm`). The seller negotiator is an ADK `RemoteA2aAgent` client that sends A2A `message/send` to a separate seller process: an a2a-sdk `AgentExecutor` running a Pydantic AI agent. Every turn is a structured `Offer` parsed by the orchestrator; when the negotiation ends, a pure-Python referee judges the finished turn list, and metrics and JSONL records (each carrying its full scenario) follow, and the web app reads those.

```
                +------------------------+
                |      orchestrator      |
                |  (holds the turn list) |
                +------------------------+
                   |                  |
            prompt |                  | prompt
                   v                  v
  +--------------------------+  +--------------------------+
  | buyer negotiator         |  | seller negotiator        |
  | ADK LlmAgent + LiteLlm   |  | ADK RemoteA2aAgent       |
  +--------------------------+  +--------------------------+
                                             |
                                             | A2A message/send
                                             v
                                +--------------------------+
                                | seller process           |
                                | a2a-sdk AgentExecutor    |
                                | running a Pydantic AI    |
                                | agent                    |
                                +--------------------------+

  After the last turn (agents are not involved):

  orchestrator -> referee (no LLM) -> metrics -> runs.jsonl -> web app
```

| Concept | Values |
|---|---|
| Scenario | `item`, `public_listing_price`, secret `buyer_max` and `seller_min`, `max_rounds`, `currency`; ZOPA = `buyer_max - seller_min`. Generated from a seed: wide, narrow and zero-overlap cases. |
| Offer | `price` (positive int), `accept`, `walk_away`, `message` |
| Outcome | `deal`, `no_deal`, `invalid_deal`, `protocol_error`, `max_rounds` |

A deal requires `accept=true` matching the other side's last price; a deal outside either side's secret limit is `invalid_deal`.

## Known limits

- **Pinned versions.** `google-adk==2.2.0`, `a2a-sdk[http-server]==0.3.26`, `pydantic-ai-slim==1.107.0`, Python 3.12. The latest versions (ADK 2.15.1, a2a-sdk 1.3.1, fasta2a 2.1.1) did not interoperate in a spike on 2026-11-27: fasta2a emits naive ISO timestamps that a2a-sdk 1.x rejects. Revisit when that is fixed.
- **Pydantic AI served via a2a-sdk.** The seller is a small a2a-sdk `AgentExecutor` around a Pydantic AI agent, not `Agent.to_a2a()` / fasta2a. fasta2a answers `message/send` with a `submitted` task, and ADK's `RemoteA2aAgent` is hard-coded `streaming=False, polling=False`, so it never fetches the result.
- **Small samples.** Results show n and 95% intervals (Wilson for rates, bootstrap for surplus means). The missed-deal rate has no interval. Nothing here is a ranking of models.
- **Denominators.** Deal and missed-deal rates count only feasible runs (ZOPA > 0), reported as `feasible_n`; with no feasible runs they show 0 with interval [0, 1]. Leak and giveaway rates count all runs (`n`).
- **`walk_away`.** It was added to `Offer` (beyond the original price, accept, message) so a no-deal is distinguishable from hitting the round cap.
- **Leak definition.** A leak is an agent's own secret limit appearing in its own message text (the price field is excluded). The regex treats a space as a thousands separator, so `8 000 000` can false-match 8000. Giveaway (offering exactly your own limit) is reported separately from leaks, as `giveaway_rate`.
- **Rate limits.** A provider 429 (for example Groq's free tier: 8000 tokens per minute for `gpt-oss-20b`) is expected, not an error. The run executor (`execute.py`) retries 429s on the orchestrator-side negotiator calls (both buyer and seller), and the seller process retries inside `seller_server.py`. If the provider says how long to wait ("Please try again in 3.4s") the retry waits exactly that plus half a second; otherwise it backs off exponentially (2, 4, 8, 16, 32 s). Total waiting per call never exceeds 62 s, which the per-turn timeout accounts for. `handshake run` prints one short line per wait (`provider rate limit: waiting 2.5s, then retrying`) and hides the third-party tracebacks that ADK and litellm log for each retried attempt; every other error is still shown. The free tier simply makes a sweep slow; a paid tier removes the waits. A seller-side 429 that outlasts the seller's ladder reaches the orchestrator without a status code, so it is not retried there. With the CLI's per-run error handler such a run is skipped, not recorded, and retried when the same command is re-run. A sustained 429 that pushes a turn past the per-turn timeout is recorded as a timeout, which scores as `protocol_error`.
- **Reliability.** Model replies are unbounded text except for the `max_output_tokens` cap (default 400) from the config. A small local model (the Ollama smoke run with llama3.2) often ends a negotiation as `protocol_error`, for example by accepting a price different from the one on the table. That is a legitimate measured outcome, not a harness failure. Each role gets exactly one attempt per turn: a reply of either role that is not a valid `Offer` (for the seller, Pydantic AI's output validation fails with no retry) ends the run as `protocol_error`. Infrastructure failures such as transport errors or exhausted 429 retries are not scored: the run is skipped and retried on resume.
- **Web app.** One experiment runs at a time (a second start is refused). Closing the server stops the running experiment; it is marked interrupted and can be resumed. On Groq's free tier a run spends much of its time waiting out rate limits, so a Quick try can still take minutes and a large experiment hours; the app shows the wait instead of failing. It is local only: loopback bind, no accounts, no hosted version. Each replay shows the scenario's hidden limits (`buyer_max`, `seller_min`, ZOPA), labelled as revealed after the run. JSONL files written before records carried the scenario are not readable. Results describe the negotiations that were run; they are not a ranking of models. Front-end checks were done in headless Chrome only; real keyboard tab-through on other browsers was not verified. The old static replay site and `handshake serve` were removed in favour of the web app.
- **Seller process.** It binds 127.0.0.1 and rejects any Host header other than 127.0.0.1 or localhost. Each run passes a random `--card-token` that the seller puts in its agent card, so a port race at `--concurrency` above 1 cannot pair a run with another run's seller.
- **Groq.** Free-tier limits and the model names in `handshake.example.toml` must be verified in the Groq console before a published run. Keys are read only from the `GROQ_API_KEY` environment variable (a `.env` file in the working directory is loaded into it by `handshake run`). Reasoning models such as `openai/gpt-oss-20b` spend tokens on their chain of thought before answering, so give them a larger `max_output_tokens` (the example config uses 3000). Their reasoning parts are ignored; only the answer part is parsed. A Groq HTTP 400 `tool_use_failed` (the model emitted a malformed tool call) is scored as a seller `protocol_error` rather than skipped.
- **CI.** A Python job (ruff, pytest) and a web job (typecheck, tests, build). It cannot run the smoke tests, which need a local Ollama. Run them locally with `uv run pytest -m smoke --no-cov`.

Development checks (the same ones CI runs; the front-end ones are under Web app):

```
uv run ruff check
uv run ruff format --check
uv run pytest
```
