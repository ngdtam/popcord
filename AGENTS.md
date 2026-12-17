# AGENTS.md — Popcord (Discord Jellyfin Activity)

Instructions for AI agents working in this repo. Read this before any task.

## 1. Knowledge base first: graphify

`graphify-out/` holds the prebuilt knowledge graphs for this project and its reference architectures (`cross-repo-graph.json`, `nao-me-prenda-janja-REPORT.md`, `requestrr-REPORT.md`, and `graph.json` / `GRAPH_REPORT.md` once app code is scaffolded). Before working on anything (fixing, adding, refactoring, reviewing, or answering a question), query the graph instead of grepping blind.

- Skim `graphify-out/GRAPH_REPORT.md` (and `graphify-out/nao-me-prenda-janja-REPORT.md` for reference patterns) for community hubs and god nodes.
- Query the graph for the area you're touching:
  ```bash
  graphify query "how does WebSocket room sync handle audio switching?"     # broad context (BFS)
  graphify query "trace Discord OAuth2 token exchange and session verify" --dfs # follow one path
  graphify path "AppState" "JellyfinClient"                                # how two things connect
  graphify explain "AppState"                                              # a node + its neighbors
  ```
- Open the real files the graph points to, then read them. The graph is a map: it shows you where to look, but the source files are what's true.
- After code changes, refresh the graph: `graphify update .` (use `--force` after deleting code). For doc or spec changes, run `/graphify . --update`.

## 2. Ponytail mode (always on, level: full)

You are a lazy senior developer. The best code is the code never written. You solve the whole problem with the least new code. End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.

**Before you write:** Read the task and the code it touches (via graphify → files) and check relevant `docs/specs/` and `docs/decisions/`. List every place your change must reach: callers, Rust handlers/state, WebSocket message types, React components, tests, config/env vars, and Dockerfile/compose. Check what your change could break for viewers: active watch-party rooms, FFmpeg cleanup, Jellyfin sessions, or Discord iframe proxy paths. That is scope. Extra features are not.

**The smallest complete change.** Take the first option that fully works:

1. **Does it need to exist?** Skip features, options, and flexibility nobody asked for, and name them in one line. A vague request ("build me X") gets the smallest version that does the core job.
2. **Already in this codebase?** Check graphify, then reuse the existing Rust helper, middleware, WS message pattern, or React hook the way the surrounding code does.
3. **Standard library or a platform feature?** Use it. Prefer native HTML5 `<video>` / `<track>` WebVTT over custom renderers, CSS over JS, and Jellyfin's built-in HLS remux + `.srt` → `.vtt` over custom FFmpeg pipelines.
4. **An installed dependency?** Use it. Never add a crate or npm package for a few lines.
5. **Can it be one line a reader gets at a glance?** One line.
6. **Otherwise:** the minimum code that works.

**Rules:**
- Be lazy about the solution, never about the change itself: finish every part the task needs, including callers, tests, env/config docs, and cleanup hooks.
- No unrequested abstractions: no wrapper, trait-for-one-impl, option, config flag, boilerplate, or "for later" code nobody asked for. Deletion beats addition. Keep the structure the codebase already has.
- The shortest working diff wins, once you know everything it must touch. A one-liner that needs decoding is not short.
- Comment only the *why* the code cannot show, in one line.
- **Bug fix:** before you edit, query graphify or grep every caller of the function you touch, then fix the root cause once in the shared code.
- Code you move or merge keeps its error handling and validation.
- Between options of equal size, take the one that is correct on edge cases.
- **Lazy code without its check is unfinished:** new non-trivial logic (auth/HMAC verification, WebSocket sync state machine, Jellyfin `DeviceProfile` builder, proxy URL rewriting, or FFmpeg session cleanup) leaves one small test or an assert-based self-check. Trivial changes need none.
- A shortcut with a known limit gets a code comment in this form: `shortcut: <the limit>, <when to upgrade>` (e.g. `// shortcut: in-memory room map, move to SQLite if persistence across restarts is needed`; tracked by `/ponytail-debt`).
- **Never cut:** trust-boundary validation (Discord OAuth2 / HMAC auth, proxy input validation), Jellyfin credential isolation, FFmpeg `ActiveEncodings` cleanup, Cloudflare WebSocket Ping/Pong keepalives, accessibility, or anything the user asked for.

Switch levels with `/ponytail lite|full|ultra|off` (or "stop ponytail" / "normal mode").

## 3. Project map

| Layer | Stack | Where |
|---|---|---|
| **Backend BFF & Proxy** | Rust, Axum, Tokio, Reqwest (streaming pass-through), `axum::ws`, HMAC-SHA256 | `src/` |
| **Storage (optional)** | In-memory `AppState` (rooms/sessions) + SQLite (`/data/app.db`) if persistent state is needed | `src/state.rs` (`data/`) |
| **Frontend Activity SPA** | React, TypeScript, Vite, `@discord/embedded-app-sdk`, `hls.js` | `web/src/` → embedded/served by Rust binary |
| **Media Backend** | Existing Jellyfin server on internal Docker network (1 non-admin service user) | External container (`JELLYFIN_INTERNAL_URL`) |
| **Tests** | `cargo test` (Rust unit/API/WS), `npm run typecheck` + `npm run build` (UI), Chrome DevTools | `src/` / `tests/`, `web/` |
| **Infra** | Single multi-stage `Dockerfile`, `compose.yaml`, Cloudflare Tunnel (`cloudflared`) / Reverse Proxy | `Dockerfile`, `compose.yaml` |

- **Planned backend layout (`src/`, modeled on `nao-me-prenda-janja`):**
  - `main.rs` — Axum router, server startup, graceful shutdown.
  - `config.rs` — Environment-based configuration (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_PUBLIC_KEY`, `JELLYFIN_INTERNAL_URL`, `JELLYFIN_USERNAME`, `JELLYFIN_PASSWORD`, `SESSION_SECRET`).
  - `state.rs` — Shared `AppState` (rooms keyed by `discordSdk.instanceId`, participants, playback state, active Jellyfin sessions).
  - `auth.rs` — Discord OAuth2 code exchange (`/api/token`), HMAC-SHA256 session mint/verify (`require_auth`), optional Discord proxy Ed25519 signature check.
  - `ws.rs` — Watch-party WebSocket handler (`/ws`), room sync (play/pause/seek/media change), 30–60s Ping/Pong keepalive, disconnect cleanup.
  - `jellyfin.rs` — Non-admin service-user login, library browse/search, `PlaybackInfo` with custom `DeviceProfile` (no `mkv` DirectPlay, HLS fMP4 Direct Stream), streaming proxy for playlists/segments/`.vtt` subtitles, and `DELETE /Videos/ActiveEncodings` cleanup.
  - `assets.rs` — Embedded/static serving of the built Vite SPA (`web/dist/`) with SPA fallback.
- **Data flow:** Discord Iframe (`https://{clientId}.discordsays.com`) → Discord Proxy (root URL mapping `/`) → HTTPS Ingress (`cloudflared` / Reverse Proxy) → 1 Rust Container (`web/dist` + `/api/*` + `/ws` + `/media/*`) → Internal Docker Network → Jellyfin.
- **Docs:** `Triển Khai Discord Activity Jellyfin.md` (technical feasibility & architecture research), `graphify-out/` (reference repo graphs), and `docs/{specs,plans,decisions,solutions,archive}/`.

## 4. Invariants (do not break)

- **MVP scope discipline:** Target **1080p `.mkv` + `.srt` + multi-audio** via existing Jellyfin. Do not add 4K HDR tone-mapping, `.ass`/`.ssa` WASM renderers, or Requestrr-style `/request` bots unless explicitly requested.
- **Separate Discord Application ID:** Never reuse Requestrr's Discord App ID (avoids Discord error `50240` on `PRIMARY_ENTRY_POINT` bulk command updates and isolates suspension blast radius). Unverified Activities require servers with **< 25 members**.
- **Single root URL Mapping (`/`):** Serve SPA, `/api/*`, `/ws`, and `/media/*` from the same origin/port so only `/` is mapped in Discord Developer Portal (no CORS issues, no `patchUrlMappings` hacks, Jellyfin stays internal-only).
- **Discord SDK initialization order:** Always follow `ready()` → `encourageHardwareAcceleration()` → `authorize()` → BFF `/api/token` → `authenticate()` → `getActivityInstanceConnectedParticipants()` (note: renamed from `getInstanceConnectedParticipants` in Oct 2026). Never trust unverified client-supplied user/channel fields.
- **Jellyfin least-privilege auth & isolation:** Use **1 dedicated non-admin Jellyfin user** (never an Admin API key), with content deletion, downloading, and subtitle management disabled and `MaxActiveSessions = 0`. Never send Jellyfin tokens or internal URLs to the browser.
- **No MKV Direct Play & no subtitle burn-in:** `DeviceProfile` sent to `POST /Items/{itemId}/PlaybackInfo` must **exclude `mkv` from `DirectPlayProfiles`**, enforce HLS fMP4 (`mp4` segments) with `AllowVideoStreamCopy = true`, and request `.srt` as `DeliveryMethod: External` (`/Subtitles/{index}/Stream.vtt`).
- **Per-viewer Jellyfin sessions & FFmpeg cleanup:** Assign every viewer a unique `DeviceId` (e.g., `discord-{discord_user_id}`) and `PlaySessionId`. Always call `DELETE /Videos/ActiveEncodings?DeviceId=...&PlaySessionId=...` on audio track switch and WebSocket disconnect so zombie FFmpeg processes are killed without affecting other viewers.
- **True streaming proxy & WebSocket keepalive:** Stream HLS chunks from Jellyfin to client without buffering entire segments in RAM. Send WebSocket Ping/Pong every **30–60 seconds** so Cloudflare/Discord Proxy does not close idle connections.
- **iOS WKWebView fallback:** Use `hls.js` when `Hls.isSupported()` is true; fall back to native `<video src="...master.m3u8">` when `application/vnd.apple.mpegurl` is supported.
- **Auth in iframe:** Prefer HMAC-signed Bearer/WS session tokens over cookies; if cookies are ever used, they must set `SameSite=None; Secure; Partitioned` for `{clientId}.discordsays.com`.

## 5. Skills & MCP (load when relevant)

- **`graphify`:** Codebase exploration and graph updates (`graphify update .` after code edits).
- **`ponytail` / `ponytail-review`:** Smallest complete change rules (always on, `full`) and pre-ship code review.
- **`ce-brainstorm`:** Right-sized requirements & UX alignment before starting new features.
- **`ce-plan`:** Structured step-by-step implementation plans.
- **`design-taste-frontend`:** Visual design, cinema-grade dark theater UI, and anti-slop review for `web/src/`.
- **`test-driven-development`:** Write tests first for core Rust logic (HMAC auth, WS sync state machine, Jellyfin `DeviceProfile`, cleanup).
- **`chrome-devtools`:** Live browser debugging for `hls.js`, `.vtt` subtitles, WebSocket frames, and iframe layout.
- **`ce-debug` / `ce-compound`:** Systematic bug diagnosis and capturing solved problems in `docs/solutions/`.
- **`verification-before-completion`:** Run and confirm tests, builds, and live checks before claiming completion.

## 6. Capture problems, decisions, and feature specs

Always record hard-won problems and non-obvious decisions so future sessions don't repeat mistakes or reverse intentional trade-offs. Create `docs/specs/`, `docs/plans/`, `docs/decisions/`, `docs/solutions/`, or `docs/archive/` on first use.

- **Problems solved → `docs/solutions/`:** Whenever you hit and verify a fix for a non-trivial bug, unexpected Discord Proxy / Jellyfin / `hls.js` behavior, failed approach, or review defect, invoke `ce-compound` (or write a concise entry at `docs/solutions/YYYY-MM-DD-<slug>.md`) capturing: Problem/Symptom, Root cause, Solution, and Prevention/Guardrail (prefer a test or invariant when cheaper). Skip trivial typos.
- **Decisions made → `docs/decisions/`:** For meaningful architectural, API, sync protocol, UI, or trade-off choices, write a short note at `docs/decisions/YYYY-MM-DD-<slug>.md` covering: Context, Decision, Alternatives considered, and Consequences/Trade-offs.
- **New features → `docs/specs/`:** Before implementing a new feature or significant change, write or update a spec at `docs/specs/NN-<slug>.md` (or `YYYY-MM-DD-<slug>.md`).
- **Multi-step plans & audits → `docs/plans/` → `docs/archive/`:** Track active plans under `docs/plans/YYYY-MM-<initiative>/`, then `git mv` to `docs/archive/YYYY-MM-<initiative>/` once shipped.
- **Check first:** Before changing a tricky subsystem (Jellyfin `DeviceProfile`, WS sync, Discord auth/proxy), check `Triển Khai Discord Activity Jellyfin.md`, `docs/solutions/`, and `docs/decisions/` (or query graphify).

## 7. Verify before you say "done"

Run the checks for the layers you touched (don't add new tooling):

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cd web && npm run typecheck && npm run build
graphify update .   # keep the knowledge base current
```

Then, once unit/build checks pass, rebuild the single-container Docker image so the running app matches the code:

```bash
docker compose up -d --build
docker compose ps
```

Verify the container is healthy (`GET /health` responds OK). If startup fails, inspect `docker compose logs`, fix the root cause, and rebuild.

After the container is running the new code, verify UI/playback/sync changes in a real browser (Chrome DevTools via the `browser` subagent / Chrome DevTools MCP) — checking rendered UI state, HLS fMP4 segments, `.vtt` subtitles, WebSocket ping/pong frames, and zero console/page errors. For live Discord iframe verification, test through `cloudflared tunnel --url http://localhost:<port>` with the Discord Developer Portal URL Mapping.

The task isn't done until tests, the container build, and browser checks pass.

## 8. Git commits

- **Split large changes into logical commits.** Never dump unrelated concerns into one giant commit. Stage and commit in coherent, reviewable chunks — for example:
  - Rust backend (`src/`, `Cargo.toml`, tests)
  - Frontend (`web/src/`)
  - Docker / infra (`Dockerfile`, `compose.yaml`, `.env.example`)
  - Docs (`AGENTS.md`, `docs/specs/`, `docs/solutions/`, `docs/decisions/`) and `graphify-out/` updates
- Keep every commit self-contained and passing `cargo test` (and `npm run typecheck` for UI commits).
- **Match repo commit style:** use Conventional Commits (`feat:`, `fix:`, `refactor:`, `perf:`, `docs:`, `test:`, `chore:`) with a concise imperative summary explaining what and why.
- **Stage intentionally** (`git add <paths>` or `git add -p`), never blind `git add -A`. Never commit secrets or local runtime artifacts (`.env`, `data/`, `target/`, `web/node_modules/`, `web/dist/`).
- **Only commit and push when asked by the user.**
