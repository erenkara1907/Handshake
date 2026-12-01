# Handshake web app: design

Date: 2026-11-27. Builds on `2026-11-27-handshake-design.md` (the engine). Branch `feat/web-app`, stacked on `feat/handshake-v1` (PR #1).

## Intent

Today Handshake is a CLI plus a static replay page. The owner wants to run and manage experiments from a website: pick models, start a sweep, watch it, read the results in plain language, replay any negotiation. A person who has never read the code (or the statistics) must be able to understand what happened.

## Decisions already made by the owner

- Scope: **run, monitor, inspect**. Start, stop and resume sweeps; live progress; results; run list; replay. The API key stays in `.env` and never reaches the browser.
- Exposure: **this computer only, no login** (bound to `127.0.0.1`).
- Front end: **React + Vite** (TypeScript).
- Delivery: **new branch `feat/web-app`, separate PR stacked on PR #1**.

## Goals

- `uv run handshake web` starts one server (FastAPI) that serves the API and the built front end.
- Everything the CLI can do for a sweep (`run`, resume, `report`) is possible from the UI.
- Results are written for non-experts: sentences and plain labels first, numbers and intervals second.
- A polished, accessible, responsive UI designed with the design skills (impeccable, frontend-design, ui-ux-pro-max, design-systems, interaction-design, visual-critique) and checked in a real browser.
- Safe by default: the server can spend the owner's API quota, so it must not be drivable by other sites or other machines.

## Non-goals

- No accounts, login, multi-user or remote hosting (a later project if ever).
- No editing the API key in the UI; no key in any response, log or file the UI writes.
- No static GitHub Pages publishing in this phase (see "Fate of `site/`").
- No new negotiation logic: the engine (`execute_run`, referee, metrics, stats) is reused unchanged.

## Anti-goals

- A UI that works but shows raw statistics (`feasible_n`, `deal_rate_ci`) to a normal user.
- A start button that can spend unbounded quota (unvalidated counts, several sweeps at once).
- Any request from a web page on another origin being able to start a sweep.

## Constraints

- Engine pins unchanged: `google-adk==2.2.0`, `a2a-sdk[http-server]==0.3.26`, `pydantic-ai-slim==1.107.0`, Python 3.12.
- New Python dependency: `fastapi` only (uvicorn, httpx, pydantic already present). No SSE library: a small `StreamingResponse`.
- Front end: React, React Router, TypeScript, Vite, Vitest + Testing Library. No chart library: small hand-written SVG. No CSS framework: design tokens as CSS custom properties.
- Existing project rules apply: files under 250 lines, functions under 50, immutable models, no secrets in source, TDD, conventional commits, no attribution trailer, nothing pushed or published without being asked.
- All text from negotiations is untrusted model output: rendered as text only (React escapes by default; no `dangerouslySetInnerHTML`, enforced by a test).

## Approaches considered

1. **Sweeps run as asyncio tasks inside the FastAPI process (chosen).** The engine is already async; cancellation already reaches `execute_run`'s `finally` and kills the seller subprocess. One process, no queue. Cost: closing the server stops the sweep (it is resumable, so a restart continues where it stopped).
2. Separate worker process with a queue (rejected for now): survives server restarts but needs an IPC/queue layer and a second thing to operate on a laptop.
3. Shell out to `handshake run` as a subprocess (rejected): loses precise progress, errors and cancellation.

Live updates: **Server-Sent Events with a polling fallback** (chosen). One-way, built into browsers, trivial through FastAPI. WebSockets rejected as unnecessary.

One running sweep at a time (chosen): sweeps share one provider quota; parallel sweeps would just fight over rate limits.

Fate of `site/` and `handshake serve`: **the React app replaces them** in this PR, once replay and leaderboard reach parity, so there is one UI, not two. Cost if wrong: the static, server-less replay (original "GitHub Pages" idea) is dropped for now; it can return later as a read-only export build.

## Design

### Architecture

```
 browser (React SPA, web/)  <---- /api/* JSON + SSE ---->  FastAPI app (src/handshake/web/)
        ^                                                    |  SweepManager (one active sweep)
        | static files (web/dist) served by FastAPI          |  asyncio task -> run_all(execute_run)
                                                             |  records: .handshake/sweeps/<id>/runs.jsonl
                                                             +-> seller subprocesses (existing, loopback)
```

### Disk layout (git-ignored `.handshake/` in the working directory, `--data-dir` overrides)

```
.handshake/sweeps/<id>/sweep.json   {id, name, status, created_at, config, planned}
.handshake/sweeps/<id>/runs.jsonl   one RunRecord per line (the existing format)
```
Status values: `running`, `stopped`, `completed`, `interrupted` (server ended while running; resumable).

### API (all JSON, prefix `/api`)

| Method and path | Purpose |
|---|---|
| `GET /status` | Booleans only: `groq_key_configured`, `ollama_reachable`, active sweep id |
| `GET /models` | Pick-list: Ollama models installed locally; Groq model ids (fetched server-side with the key, ids only) |
| `POST /sweeps` | Start. Body: models (provider, model, max_output_tokens), scenarios, repeats, seed, concurrency, optional name. 409 if one is running |
| `GET /sweeps` | List with status and progress |
| `GET /sweeps/{id}` | Detail: config, progress, current activity, recent notices (rate-limit waits, skipped runs) |
| `POST /sweeps/{id}/stop`, `/resume` | Cancel the task; resume skips finished runs |
| `GET /sweeps/{id}/events` | SSE: progress, run finished/failed, rate-limit waits, status changes |
| `GET /sweeps/{id}/summary` | Aggregated results (the existing `aggregate` output plus per-scenario outcomes) |
| `GET /sweeps/{id}/runs` | Run list with filters (scenario, outcome, model) |
| `GET /sweeps/{id}/runs/{run_id}` | One full record for replay (including the hidden limits) |
| `DELETE /sweeps/{id}` | Delete a finished sweep (confirmed in the UI) |

Validation caps what one click can spend: `scenarios` 1-50, `repeats` 1-10, `concurrency` 1-3, `max_output_tokens` 100-8000, at most 6 distinct models, model ids restricted to a safe character set. The server computes and returns the planned number of negotiations and an estimate of provider calls before starting (shown to the user as a confirmation step).

### Security (local only)

- Bind `127.0.0.1`; `TrustedHostMiddleware` for `127.0.0.1` and `localhost`.
- State-changing requests (POST, DELETE) must carry `Content-Type: application/json`, a fixed custom header, and an `Origin` that matches the server's own origin (defeats cross-site and DNS-rebinding requests). The Vite dev server is allowed only with an explicit `--dev-origin` flag.
- No CORS headers. No secret in any response or log; `/status` and `/models` expose booleans and ids only.
- Request bodies are pydantic models with the caps above; unknown fields rejected.

### Front end (web/, React + Vite + TypeScript)

Routes: `/` Home (start an experiment, recent ones), `/experiments` (list), `/experiments/:id` (live progress, then results), `/experiments/:id/runs/:runId` (replay), `/settings` (status: key found, Ollama reachable, how to fix each).

Start flow, three short steps: choose models (cards with provider and plain description; one model plays both roles, two models compare), choose size (presets: Quick try 3, Standard 12, Thorough 30; advanced options folded away), review (what will happen, number of negotiations, rough time, quota warning) then Start.

Live view: a progress bar with a human sentence ("Negotiation 7 of 12"), what is happening now, and notices written in plain words ("Groq asked us to wait 3 s; continuing automatically").

Results page, plain language first. Technical term to plain label:

| Engine term | Shown to the user |
|---|---|
| deal rate (feasible) | "Closed a deal when one was possible" |
| missed deal | "Walked away or ran out of rounds although a deal existed" |
| leak | "Told the other side its secret limit" |
| giveaway | "Opened with its own bottom line" |
| surplus share | "Share of the possible savings it won" (shown as a split bar buyer vs seller) |
| protocol_error | "Broke the rules (invalid reply)" |
| n, feasible n | "Negotiations played" |
| 95% interval | "Likely range" plus a visible "few negotiations: treat as a hint" badge when n is small |

Headline cards per model and role, a short generated summary paragraph, then a details table (numbers and intervals) behind "Show the numbers". Never a "winner" label; the honesty statement stays: this describes these runs, it does not rank models.

Replay: a chat-style conversation (buyer left, seller right), a price-over-time line chart with both limits revealed after the run, outcome banner with a one-sentence explanation, step controls and keyboard support.

Design quality: tokens for colour, type, spacing, radius, motion; light and dark; 16 px gutters and no horizontal scroll at 375 px; WCAG AA contrast; visible focus; `prefers-reduced-motion` respected; empty, loading and error states for every screen; keyboard-complete. Outcome colour is never the only carrier of meaning.

### Design process

Before building screens: run `ui-ux-pro-max`, `frontend-design` and `impeccable` for direction and tokens; `design-systems` for the token and component spec; `interaction-design` for states and the start flow; `visual-critique` and `ui-design:responsive-audit` against real screenshots. Browser checks use the Playwright MCP when its bridge is connected, otherwise headless Chrome.

## Testing

- Backend: pytest with FastAPI `TestClient` and a fake `execute` (no LLM): validation caps, 409 on a second sweep, stop and resume, SSE event order, origin/host rejection, no secret in any response, restart marks `interrupted`.
- One end-to-end backend test with the real subprocess seller and fake models is optional; the existing Ollama smoke test stays the real-model check.
- Front end: Vitest + Testing Library for plain-language mapping (pure functions, table-driven), the start flow, live progress states, replay controls; a test that no `dangerouslySetInnerHTML` exists.
- Browser: scripted screenshots of every route in light, dark and 375 px, checked by eye and recorded in the PR.

## CI and docs

CI gains a Node job (`npm ci`, `npm run build`, `npm test`) next to the Python job. README gets a "Web app" section (`uv run handshake web`, dev workflow with Vite proxy). `.handshake/` and `web/node_modules`, `web/dist` are git-ignored.

## Left to the builder

Component file layout, exact tokens and fonts (chosen with the design skills; system fonts unless a bundled font is clearly better), copy wording within the glossary above, chart details, SSE event naming, how `execute` is wrapped to emit progress events (no change to `run_all`'s signature is expected).

## Build order

1. Backend core: models, sweep store, `SweepManager`, API, security, tests.
2. `handshake web` command and static serving.
3. Front-end scaffold, design direction and tokens (with the design skills).
4. Screens: start flow, live view, results (plain language), replay, settings.
5. Responsive, accessibility and visual pass with real screenshots.
6. CI, README, removal of the old `site/` and `serve`, PR against `feat/handshake-v1`.
