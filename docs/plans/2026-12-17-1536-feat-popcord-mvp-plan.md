---
title: Popcord MVP - Plan
type: feat
date: 2026-12-17
topic: popcord-mvp
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Popcord MVP - Plan

## Goal Capsule

- **Objective:** Let a small Discord friend group (<25 members, no Nitro) watch 1080p Movies and TV series together from an existing Jellyfin server inside a Discord Activity with synchronized playback and independent per-viewer subtitles and audio tracks.
- **Means:** A single-container Rust backend and web Activity SPA served under Discord's root URL mapping (`/`), paired with a password-protected `/admin` settings page on a separate local-only port (KTD1, KTD2).
- **Product authority:** This Product Contract governs MVP behavior, scope boundaries, and success criteria; `AGENTS.md` and `Triển Khai Discord Activity Jellyfin.md` govern technical invariants.
- **Execution profile:** Ships as a single PR covering the greenfield Rust backend, React Activity + `/admin` UI, and single-container Docker setup.
- **Stop conditions:** Stop and report if the target Jellyfin instance rejects the `DeviceProfile` or `DELETE /Videos/ActiveEncodings` contract, or if Discord Developer Portal credentials are unavailable for live iframe verification.
- **Completion owner:** Implementing agent (`ce-work`) executes U1–U6, passes all Rust, TypeScript, container build, and Chrome DevTools browser checks; operator runs final live Discord iframe verification through `cloudflared`.
- **Open blockers:** None (`Resolve Before Planning` is empty).

---

## Product Contract

### Summary

Popcord is a self-hosted Discord Activity that streams 1080p Movies and TV series (seasons and episodes) from an existing Jellyfin server to everyone in a Discord voice channel. Any participant can play, pause, seek, and pick media under soft sync, while each viewer independently switches `.srt` subtitles and audio tracks without interrupting the room. Operators configure Discord and Jellyfin credentials through a password-protected `/admin` web page bound to a separate local-only port off the public tunnel.

### Problem Frame

A friend group of under 25 members on Discord without Nitro currently watches Jellyfin movies and shows together via Discord screen share. Non-Nitro screen share caps video at 720p/30fps, ties up the host's computer, and forces every viewer onto the host's single audio and subtitle track. The group watches mostly on desktop computers and wants native 1080p playback inside Discord Activities where anyone can control playback and pick their own audio and subtitle tracks.

### Key Decisions

- **1080p `.mkv` + `.srt` + multi-audio scope.** Keeps MVP streaming fast and avoids heavy transcoding or WASM subtitle rendering. Governs R5, R6. (session-settled: user-directed — chosen over 4K HDR/DV tone-mapping and `.ass`/`.ssa` WASM renderers: keeps MVP lean and avoids hardware-heavy pipelines)
- **Dedicated non-admin Jellyfin service user.** Isolates credentials and reuses Jellyfin's built-in remuxing without risking library mutations. Governs R12, R13. (session-settled: user-directed — chosen over Admin API key and direct Radarr/Sonarr paths: limits blast radius and avoids custom media scanning)
- **Separate Discord Application ID with no `/request` bot.** Keeps Popcord isolated from Requestrr within Discord's <25-member Unverified Activity limits. Governs R1. (session-settled: user-directed — chosen over sharing Requestrr's Discord App ID: avoids Discord `50240` entry-point conflicts and isolates suspension risk)
- **Single-container Rust backend on root URL mapping `/`.** Serves the Activity SPA, API, WebSocket, and streaming media proxy from one origin with no CORS workarounds. Governs R1, R13. (session-settled: user-directed — chosen over multi-container or Node/Python runtimes: matches the `nao-me-prenda-janja` blueprint and keeps Jellyfin internal-only)
- **Movies and TV series in v1.** Supports both movie nights and episodic show watching from day one. Governs R2. (session-settled: user-directed — chosen over Movies-only v1: the friend group watches TV shows together as well)
- **Open remote watch-party controls.** Lets any room participant play, pause, seek, or switch media without host handoffs. Governs R8. (session-settled: user-approved — chosen over host-only or hybrid locks: fits a small trusted friend group with least friction)
- **Soft sync for late joiners and buffering.** Keeps the room moving instead of pausing everyone when one viewer stalls or switches audio. Governs R9. (session-settled: user-approved — chosen over wait-for-all buffering pauses and manual sync-only: prevents one weak connection from interrupting the group)
- **Manual "Next Episode" end-of-episode overlay.** Gives the group an explicit handoff to the next episode without unexpected auto-advance. Governs R10. (session-settled: user-approved — chosen over auto-play countdown and bare return-to-library: matches group pacing)
- **Password-protected `/admin` on a separate local-only port.** Enables live credential updates without exposing operator controls on the public Discord tunnel. Governs R11, R12. (session-settled: user-directed — chosen over `.env`-only config and public `/admin` on the tunnel port: avoids restarts while keeping admin access LAN-only)
- **Pure Discord Activity launcher in v1.** Relies on Discord's built-in Activities launcher and defers a `/watch` slash command to a later phase. Governs R1.
- **Desktop-first React/TypeScript/Vite + `hls.js` UI with native iOS HLS fallback.** Matches the `AGENTS.md` frontend proposal while remaining usable if a friend joins from iOS. Governs R5.

### Actors

- A1. **Viewer** — Any Discord voice channel member who launches or joins Popcord from Discord (primarily desktop computers).
- A2. **Operator** — The self-hoster who deploys the container and manages Discord and Jellyfin credentials on the local network.
- A3. **Jellyfin Server** — Existing internal media server providing library metadata, HLS fMP4 remux streams, and WebVTT subtitles under one non-admin service user.

### Requirements

**Activity Launch & Library Browsing**

- R1. Viewers launch Popcord directly from Discord's Activities launcher in a voice channel, authenticate through Discord's embedded app flow, and join the watch-party room scoped to that Activity instance.
- R2. Viewers browse and search Jellyfin Movies and TV series (drilling from Series to Season to Episode) inside the Activity UI.
- R3. When Popcord has not yet been configured with valid Jellyfin credentials, the Activity displays a clear setup-needed screen instructing the operator to open the local admin page.
- R4. Viewers see who is currently connected in the watch-party room alongside the media picker and player.

**Playback, Subtitles & Audio Switching**

- R5. Popcord streams 1080p `.mkv` media via Jellyfin HLS fMP4 remuxing without MKV Direct Play on desktop browsers using `hls.js`, falling back to native HLS when `hls.js` is unsupported (such as iOS WKWebView).
- R6. Each viewer independently selects external `.srt` subtitles (delivered as WebVTT, or Off) and switches between available audio tracks without altering other viewers' subtitle or audio choices.
- R7. Switching audio tracks or disconnecting from a room cleans up only that viewer's active Jellyfin encoding session so no zombie FFmpeg processes remain and other viewers' playback is unaffected.

**Watch-Party Sync & Room Lifecycle**

- R8. Any connected viewer in the room can select a movie or episode, play, pause, and seek, broadcasting the updated playback state to all participants.
- R9. Late joiners automatically seek to the room's current live playback position, and any viewer who drifts due to buffering or an audio track switch quietly catches up to the room timestamp without pausing other viewers.
- R10. When a TV episode finishes playing, the player displays an end-of-episode overlay with a manual "Next Episode" action (when a next episode exists) and a "Back to Library" action.

**Local Admin Configuration & Isolation**

- R11. Operators manage Popcord's Discord and Jellyfin settings through a password-protected `/admin` web interface served on a separate local-only port that is never exposed on the public Discord Activity port.
- R12. Changes saved in `/admin` persist across container restarts in a local data volume, validate Jellyfin connectivity on demand, and apply to new Activity requests without restarting the container.
- R13. Popcord authenticates to Jellyfin using a single dedicated non-admin service user (with deletion, downloading, and subtitle management disabled and `MaxActiveSessions = 0`) and never exposes Jellyfin tokens or internal URLs to Discord Activity clients.
- R14. Watch-party rooms are ephemeral per Discord voice channel instance; when the last viewer disconnects, the room state resets and all remaining Jellyfin encoding sessions for that room are cleaned up.

### Key Flows

```mermaid
flowchart TB
  Op["Operator (LAN)"] -->|"Local-only port /admin"| Admin["Admin Config & /data volume"]
  Admin -->|"Live config"| Core["Popcord Container (Public / port)"]
  Discord["Viewers in Discord Voice"] -->|"HTTPS + WS via Discord Proxy"| Core
  Core -->|"Non-admin service user"| JF["Internal Jellyfin Server"]
```

- F1. **First-run operator setup**
  - **Trigger:** Operator starts the Popcord container for the first time.
  - **Actors:** A2, A3
  - **Steps:** Operator opens `/admin` on the local-only port, signs in with the admin password, enters Discord App credentials and internal Jellyfin URL + non-admin service-user credentials, runs a connection test, and saves.
  - **Outcome:** Credentials persist in the local volume and the Activity immediately serves the Jellyfin library without a container restart.
  - **Covered by:** R3, R11, R12, R13

- F2. **Start a movie or episode watch party**
  - **Trigger:** A viewer launches Popcord from Discord's Activities launcher in a voice channel.
  - **Actors:** A1, A3
  - **Steps:** Viewer authenticates via Discord, browses Movies or drills into Series → Season → Episode, and selects a title; Popcord starts synchronized playback for the room and streams per-viewer HLS fMP4 segments and WebVTT subtitles through the backend proxy.
  - **Outcome:** All connected viewers start playing the selected title in sync with open remote controls.
  - **Covered by:** R1, R2, R4, R5, R8, R13

- F3. **Independent audio and subtitle switching mid-playback**
  - **Trigger:** One viewer selects a different audio track or subtitle track while the room is playing.
  - **Actors:** A1, A3
  - **Steps:** Subtitle selection swaps the local WebVTT track immediately; audio switching terminates only that viewer's previous Jellyfin encoding session, requests a new stream for the chosen audio index, and seeks back to the room's live timestamp.
  - **Outcome:** The viewer resumes in sync with the chosen audio/subtitles while other viewers experience zero interruption.
  - **Covered by:** R6, R7, R9

- F4. **Episode completion and room teardown**
  - **Trigger:** A TV episode reaches its end, or all viewers leave the Activity.
  - **Actors:** A1, A3
  - **Steps:** On episode end, Popcord shows "Next Episode" and "Back to Library" controls so any viewer can advance when ready; when the final viewer disconnects, Popcord clears the room state and terminates any lingering Jellyfin encodings.
  - **Outcome:** The group advances episodes at its own pace and idle rooms leave zero dangling Jellyfin transcode sessions.
  - **Covered by:** R7, R10, R14

### Acceptance Examples

- AE1. **Late joiner catches up automatically**
  - **Covers R8, R9.**
  - **Given:** Two viewers are watching a movie at 14:30 in a playing state.
  - **When:** A third viewer joins the Popcord Activity in the same voice channel.
  - **Then:** The third viewer loads the active movie and automatically seeks near 14:30 without pausing or interrupting the first two viewers.

- AE2. **Single-viewer audio switch without room interruption**
  - **Covers R6, R7, R9.**
  - **Given:** Two viewers are watching a multi-audio `.mkv` episode together in sync.
  - **When:** Viewer 1 switches from Audio Track 1 to Audio Track 2.
  - **Then:** Only Viewer 1's prior Jellyfin encoding session is stopped, Viewer 1's player reloads with Audio Track 2 and catches up to the live room timestamp, and Viewer 2 continues playing Audio Track 1 uninterrupted.

- AE3. **Per-viewer subtitle toggle**
  - **Covers R6.**
  - **Given:** Two viewers are watching the same movie.
  - **When:** Viewer 1 enables English `.srt` subtitles while Viewer 2 keeps subtitles Off (or picks another `.srt` track).
  - **Then:** Each viewer sees only their own selected subtitle track with no server-side burn-in and no effect on the other viewer.

- AE4. **Manual next-episode transition**
  - **Covers R8, R10.**
  - **Given:** The room finishes Episode 3 of a TV season that has an Episode 4.
  - **When:** Playback reaches the end of Episode 3.
  - **Then:** Playback stops and displays "Next Episode" and "Back to Library"; when any viewer clicks "Next Episode", all viewers transition to Episode 4 in sync.

- AE5. **Unconfigured startup state**
  - **Covers R3, R11.**
  - **Given:** The container is running with no saved Jellyfin credentials yet.
  - **When:** A viewer opens Popcord inside Discord.
  - **Then:** The Activity renders a clear setup-needed message pointing the operator to the local `/admin` page rather than an unhandled error or blank screen.

- AE6. **Last-viewer disconnect cleanup**
  - **Covers R7, R14.**
  - **Given:** One or more viewers have active Jellyfin remux streams in a room.
  - **When:** The last remaining viewer closes the Activity or disconnects from the WebSocket.
  - **Then:** Popcord terminates all active Jellyfin encoding sessions for that room and resets the room state for the next watch party.

### Success Criteria

- 1080p Movies and TV episodes play smoothly on desktop computers inside Discord Activities without Nitro, replacing 720p/30fps screen share for the group's watch nights.
- Switching `.srt` subtitles or audio tracks works reliably per viewer without desyncing the room or leaving zombie FFmpeg processes in Jellyfin.
- Local 1080p HLS fMP4 stream startup completes quickly enough (target assumption: within ~5 seconds on local Jellyfin) that viewers do not ask to fall back to screen share.
- Updating Jellyfin or Discord settings on the local `/admin` port takes effect cleanly without container restarts and without exposing `/admin` on the public Discord Activity port.

### Scope Boundaries

**Deferred for later**
- Discord `/watch <title>` slash command to launch a voice channel Activity invite.
- Auto-play next episode countdown timer.
- Host-only permission locks or host transfer controls.
- Persistent watch-party history or resume-from-last-position across empty rooms.
- Rich mobile-first layout polish beyond native HLS playback compatibility.

**Outside this product's identity**
- 4K HDR / Dolby Vision tone-mapping pipelines.
- Client-side `.ass`/`.ssa` WASM subtitle rendering.
- Requestrr replacement or media `/request` bot commands.
- Direct filesystem streaming from Radarr/Sonarr folders (bypassing Jellyfin).
- Multi-server public Verified Discord Activity support (>25 members).

### Dependencies & Assumptions

- **Existing Jellyfin server:** Reachable on the internal Docker network with a dedicated non-admin service account configured per R13.
- **Discord Developer Portal app:** Dedicated separate Discord Application with Activities enabled and root URL mapping `/` pointed at Popcord's public HTTPS ingress (`cloudflared` or reverse proxy).
- **Local `/admin` network boundary:** Operator binds the admin port to localhost or LAN in `compose.yaml` and never forwards it through the public tunnel.
- **Stream startup latency assumption:** Because no hard latency threshold was specified, planning assumes ~5 seconds to first frame on local Jellyfin HLS fMP4 remux as the working target.
- **Technical invariants:** `AGENTS.md` (Section 4) and `Triển Khai Discord Activity Jellyfin.md` govern Discord SDK initialization order, WebSocket 30–60s Ping/Pong keepalive, streaming pass-through proxying, and HMAC-SHA256 iframe auth.

### Outstanding Questions

**Resolve Before Planning**
- None.

**Deferred to Planning**
- How should the initial `/admin` password be bootstrapped on first run (e.g., environment variable vs. first-visit password setup screen)?
- What persistent storage format under `/data/` (e.g., single JSON/TOML config file vs. SQLite) best fits live-reloaded `/admin` settings with minimal carrying cost?
- What drift threshold (e.g., 2–3 seconds) and soft-sync correction cadence prevent oscillation during brief buffering or audio switches?
- Should `/admin` allow filtering which Jellyfin libraries appear in Popcord (if the service user has access to more than Movies and TV Shows)?

### Sources

- `AGENTS.md` — Project architecture map, Ponytail rules, and non-negotiable Discord/Jellyfin invariants.
- `Triển Khai Discord Activity Jellyfin.md` — Technical feasibility research covering Jellyfin `DeviceProfile`, HLS fMP4 remuxing, `.srt`→`.vtt`, multi-audio switching cleanup, Cloudflare WebSocket Ping/Pong, and iOS WKWebView fallback.
- `graphify-out/nao-me-prenda-janja-REPORT.md` — Reference knowledge graph for the single-binary Rust/Axum Discord Activity BFF blueprint.
- `graphify-out/requestrr-REPORT.md` — Reference knowledge graph for Requestrr settings/configuration patterns.

---

## Planning Contract

Product Contract preservation: Product Contract unchanged.

### Key Technical Decisions

- KTD1. **Atomic `/data/config.json` with live-reloaded `Arc<RwLock<RuntimeConfig>>` (governs R11, R12, R13).** Store Discord credentials, `allowed_guild_ids`, Jellyfin connection settings, Argon2id admin password hash, and separate 32-byte auto-generated `session_secret` and `admin_session_secret` keys in one `0600` JSON file written via temp-file plus atomic rename; avoids SQLite migrations and C-toolchain Docker bloat while allowing zero-restart updates.
- KTD2. **Dual-listener Axum server inside one container (governs R1, R11).** Run the public Activity router on `PUBLIC_BIND_ADDR` (default `0.0.0.0:8080`, serving SPA, `GET /health`, `GET /api/config`, `/api/*`, `/ws`, `/media/{token}/*`, and `/.proxy/api/token`, returning `404` for `/admin` and `/admin/*`) and a separate admin router on `ADMIN_BIND_ADDR` (default `0.0.0.0:8081`, mapped to localhost/LAN only in `compose.yaml`) so `/admin` cannot be reached through the public Discord tunnel.
- KTD3. **Domain-separated HMAC-SHA256 session, media, and admin tokens (governs R1, R5, R6, R11, R13).** Mint 24-hour HMAC-signed Bearer/WS session tokens (`typ: "session"`, `user_id`, `instance_id`, `exp`) and scoped media tokens (`typ: "media"`, `user_id`, `exp`) signed with `session_secret`, plus admin session tokens (`typ: "admin"`, `exp`) signed with `admin_session_secret` in an `HttpOnly; SameSite=Strict` cookie, with `#[serde(deny_unknown_fields)]` on every claims struct so tokens cannot replay across scopes while native `<video>`, `<track>`, and `<img>` authenticate via `/media/{media_token}/...` paths.
- KTD4. **Per-viewer Jellyfin session binding, `PlaySessionId` capture, and HLS playlist rewriter (governs R5, R6, R7, R13, R14).** Authenticate the non-admin service user once per viewer `DeviceId = discord-{user_id}` (caching `DeviceId -> AccessToken` in memory), serialize per-viewer stream starts behind `POST /api/playback/start` (stopping any prior encoding first), capture Jellyfin's server-generated `PlaySessionId` and effective `DeviceId` from `PlaybackInfo` / `TranscodingUrl` for `DELETE /Videos/ActiveEncodings`, rewrite Jellyfin HLS playlists to strip `api_key` from both segment URIs and `#EXT-X-MAP:URI="..."` fMP4 init lines under a case-insensitive upstream path allowlist (`/videos/`, `/items/.../images/`), and stream bytes pass-through with `reqwest` without buffering whole segments in RAM.
- KTD5. **In-memory room sync with gated 3-zone soft sync, EOF clamping, and 8-second disconnect grace (governs R4, R8, R9, R10, R14).** Key ephemeral rooms by `instance_id` with authoritative `{ item_id, media_type, series_id, season_id, duration_ms, playing, position_ms, updated_at_ms }`, clamp live position to `duration_ms` and pause at EOF, emit `server_now_ms` in sync messages, send 35s WebSocket Ping/Pong keepalives, trigger WS mutations only from custom player controls (never DOM `<video>` events), suspend 3-zone soft sync (<0.5s ignore, 0.5–2.5s `playbackRate` 0.95x–1.05x, >2.5s hard seek) while loading/buffering (`readyState < HAVE_FUTURE_DATA`), switching audio, or within a 5s post-seek cooldown, and wait 8 seconds after WS disconnect before calling `DELETE /Videos/ActiveEncodings`.
- KTD6. **Client HEVC probe and disabled bitmap subtitles (governs R5, R6).** Pass client HEVC support from `MediaSource.isTypeSupported` into `POST /api/playback/start` so `DeviceProfile` sends `EnableDirectPlay: false` with an empty `DirectPlayProfiles` array and allows HEVC video stream copy only when playable; exclude bitmap subtitles (`PGS`, `VobSub`) from Jellyfin burn-in and show them disabled with a label in the subtitle picker.
- KTD7. **First-run `/admin` password bootstrap, env seeding, and unauthenticated `/api/config` probe (governs R3, R11, R12).** Seed `DISCORD_*` and `JELLYFIN_*` env vars only when `/data/config.json` fields are absent so saved `/admin` edits survive container restarts, keep `ADMIN_PASSWORD` as an explicit recovery override (otherwise prompt to set an Argon2id password on first `/admin` visit), and expose unauthenticated `GET /api/config` returning `{ configured, discord_client_id }` before `new DiscordSDK(clientId)`.

### High-Level Technical Design

```mermaid
flowchart TB
  subgraph Public["Public Ingress (Discord Proxy -> :8080)"]
    SPA["React Activity SPA (web/dist)"]
    API["/api/config, /api/token, /api/library/*, /api/playback/start"]
    WS["/ws (Room Sync + 35s Ping/Pong)"]
    Media["/media/{media_token}/* (Streaming Proxy + M3U8 Rewriter)"]
  end
  subgraph Local["LAN / Host Only (:8081)"]
    AdminUI["/admin SPA"]
    AdminAPI["/admin/api/* (Argon2id Auth + Test + Live Reload)"]
  end
  subgraph Core["Shared AppState (Rust / Tokio)"]
    Cfg["Arc<RwLock<RuntimeConfig>> <-> /data/config.json"]
    Rooms["Rooms Map (by instance_id) + Per-Viewer ActiveEncodings"]
    JFClient["JellyfinClient (Non-Admin Token + Singleflight 401 Refresh)"]
  end
  AdminAPI --> Cfg
  AdminAPI -->|"Stop old encodings before swap"| JFClient
  API --> Cfg
  API --> JFClient
  WS --> Rooms
  WS -->|"8s grace / room empty cleanup"| JFClient
  Media --> JFClient
  JFClient -->|"Internal Docker Network"| JF["Jellyfin Server"]
```

```mermaid
sequenceDiagram
  participant V1 as Viewer 1 (Desktop)
  participant WS as /ws Room Engine
  participant API as /api/playback/start
  participant JF as Internal Jellyfin
  V1->>API: POST /api/playback/start (item_id, audio_index, hevc_supported)
  API->>JF: DELETE /Videos/ActiveEncodings (old DeviceId + PlaySessionId)
  API->>JF: POST /Items/{id}/PlaybackInfo (no mkv DirectPlay, HLS fMP4, External SRT)
  JF-->>API: MediaSource + TranscodingUrl + Audio/Subtitle MediaStreams
  API-->>V1: Signed /media/{token}/...master.m3u8 + tracks + /media/{token}/...vtt
  V1->>V1: Reload hls.js & soft-sync to room live timestamp
  V1--xWS: Disconnect
  Note over WS: Wait 8s reconnect grace
  WS->>JF: DELETE /Videos/ActiveEncodings (DeviceId + PlaySessionId)
```

### Output Structure

```text
Cargo.toml
Dockerfile
compose.yaml
.env.example
src/
  main.rs         # Dual-listener Axum startup (:8080 public, :8081 local admin) + SIGTERM cleanup
  config.rs       # /data/config.json atomic persistence, env bootstrap, Argon2id admin password
  error.rs        # Typed ApiError -> JSON HTTP responses
  state.rs        # AppState (RuntimeConfig RwLock, Rooms, ActiveEncoding registry, JellyfinClient)
  auth.rs         # Discord OAuth2 /api/token (and /.proxy/api/token), HMAC session & media tokens
  jellyfin.rs     # Non-admin login + singleflight 401 refresh, library browse, DeviceProfile, proxy + M3U8 rewrite
  ws.rs           # Room sync state machine, 35s Ping/Pong keepalive, 8s disconnect grace cleanup
  admin.rs        # Local-only /admin/api/* auth, config read/write, Jellyfin connection test, live reload
  assets.rs       # Embedded/static serving of web/dist for public SPA and /admin route
tests/
  api_integration.rs  # Axum router tests with mock Jellyfin/Discord servers (auth, admin, proxy, WS)
web/
  package.json
  vite.config.ts
  tsconfig.json
  index.html
  src/
    main.tsx
    App.tsx              # Routes between Activity SPA and /admin SPA
    lib/discord.ts       # SDK init order (ready -> encourageHardwareAcceleration -> authorize -> /api/token -> authenticate)
    lib/sync.ts          # WS client, clock offset calculation, 3-zone soft sync controller
    lib/api.ts           # Typed BFF client for /api/* and /admin/api/*
    components/
      SetupRequired.tsx  # R3 unconfigured state
      LibraryBrowser.tsx # Movies & TV Series -> Season -> Episode + search
      PlayerView.tsx     # hls.js + native iOS fallback, custom controls, audio/subtitle menus, Next Episode overlay
      AdminPanel.tsx     # First-run password setup, login, Discord/Jellyfin form, library filter, connection test
```

### System-Wide Impact

- **Auth & network boundary:** Public port `:8080` never mounts `/admin*` routes; admin port `:8081` never serves Activity or media proxy routes. Jellyfin internal URL and access token never leave Rust memory.
- **Jellyfin session & token resilience:** Singleflight 401 refresh re-authenticates the dedicated non-admin Jellyfin user transparently if Jellyfin restarts or expires tokens. When `/admin` updates Jellyfin credentials, active encodings are stopped using the *previous* Jellyfin client before swapping in the new client.
- **Graceful shutdown:** `SIGTERM` / `SIGINT` drains all tracked `(DeviceId, PlaySessionId)` entries via `DELETE /Videos/ActiveEncodings` before process exit.
- **Proxy streaming & keepalive:** Media proxy pipes `reqwest` byte streams directly to Axum responses without buffering whole segments; WebSocket sends Ping frames every 35s to survive Cloudflare Workers idle timeouts.

### Risks & Dependencies

| Risk / Dependency | Impact | Mitigation |
|---|---|---|
| Jellyfin 12.x removed legacy `/emby/*` paths | Playback or browse 404s on modern Jellyfin | Use standard Jellyfin REST paths (`/Users/AuthenticateByName`, `/Items`, `/Videos/...`) exclusively |
| Discord webview autoplay block (`NotAllowedError`) | Late joiners fail to auto-start audio | Catch `play()` rejection and show a one-click "Join Audio" overlay synced to live timestamp |
| HLS fMP4 `#EXT-X-MAP:URI` leaks `api_key` or breaks relative paths | Init segment 401/404 or credential leak | Rewrite both bare URI lines and `#EXT-X-MAP:URI="..."` attributes in M3U8 proxy, stripping `api_key` |
| Rapid audio switching or media switching races | Orphaned FFmpeg processes or stale stream load | Serialize per-viewer `POST /api/playback/start` and cancel/delete prior `PlaySessionId` server-side |

### Deferred Implementation Notes

- Exact `hls.js` buffer length parameters and stall-recovery tuning will be verified against real 1080p `.mkv` remux playback during implementation.
- Cinema-theater visual styling and layout tokens for `web/src/` will be crafted during implementation using `design-taste-frontend` and verified in Chrome DevTools.
- Exact Jellyfin `CollectionType` values (`movies`, `tvshows`) on the operator's Jellyfin library will be verified during live container smoke testing.

---

## Implementation Units

### U1. Rust Crate, Persistent Config & Dual-Port Server Skeleton

- **Goal:** Establish the Cargo project, typed error handling, atomic `/data/config.json` persistence with Argon2id admin password hashing, shared `AppState`, and dual-port Axum server (`:8080` public, `:8081` local admin) with `/health` and `SIGTERM` shutdown hooks.
- **Requirements:** R3, R11, R12, R14 (KTD1, KTD2, KTD7).
- **Dependencies:** None.
- **Files:** `Cargo.toml`, `src/main.rs`, `src/config.rs`, `src/error.rs`, `src/state.rs`. Unit tests live inline in `src/config.rs` and `src/state.rs` (catches atomic write, permissions, env bootstrap, and state lock semantics; misses multi-socket networking covered in `tests/api_integration.rs`).
- **Approach:**
  1. Initialize `Cargo.toml` with `axum` (ws), `tokio`, `reqwest` (rustls, stream), `serde`/`serde_json`, `hmac`/`sha2`, `argon2`, `rand`, `tower-http`, `tracing`, and `rust-embed` (or `ServeDir`).
  2. Implement `config.rs` per KTD1 and KTD7: load `/data/config.json` if present, seed `DISCORD_*` and `JELLYFIN_*` env vars only for missing/unset fields so saved `/admin` edits persist across restarts, keep `ADMIN_PASSWORD` as an explicit override, auto-generate and persist separate 32-byte `session_secret` and `admin_session_secret` keys, and write updates atomically (`temp` + `chmod 0600` + `rename`).
  3. Implement `state.rs` holding `Arc<RwLock<RuntimeConfig>>`, rooms map, per-viewer `ActiveEncoding` map, and `RwLock<Option<JellyfinClient>>`.
  4. Wire `main.rs` per KTD2 to spawn both listeners concurrently with `GET /health` on `:8080`, `GET /api/config` returning `{ configured, discord_client_id }`, HTTP request tracing that redacts `/media/<redacted>/...`, and graceful `SIGTERM` shutdown draining active encodings.
- **Execution note:** Implement config persistence and password hashing test-first.
- **Patterns to follow:** `nao-me-prenda-janja` `AppState`, `ApiError`, and `main.rs` router separation (`graphify-out/nao-me-prenda-janja-REPORT.md`).
- **Test scenarios:**
  - Saving config writes valid JSON atomically with `0600` permissions and preserves `session_secret` and `admin_session_secret` across reloads.
  - Saved `/admin` values in `/data/config.json` survive container restart even when `DISCORD_*` and `JELLYFIN_*` bootstrap env vars remain set.
  - Loading with missing `/data/config.json` succeeds in unconfigured state (`configured: false`) and generates non-empty signing secrets.
  - Admin password verification succeeds with `ADMIN_PASSWORD` env override and with Argon2id hash persisted after first-run setup; rejects wrong passwords.
  - Covers AE5. `GET /api/config` on the public router returns `{ configured: false, discord_client_id: null }` when unconfigured, and never leaks secrets or Jellyfin URLs.
  - Public router returns 404 for `/admin` and `/admin/api/*` paths.
- **Verification:** `cargo test` passes all config/state/router tests and `cargo clippy --all-targets -- -D warnings` is clean.

### U2. Discord OAuth2 Auth, HMAC Session & Media Tokens

- **Goal:** Implement Discord OAuth2 authorization code exchange, HMAC-SHA256 session token minting/verification middleware, and URL-path media token minting/verification for iframe-safe media requests.
- **Requirements:** R1, R13 (KTD3).
- **Dependencies:** U1.
- **Files:** `src/auth.rs`, `src/assets.rs`, `tests/api_integration.rs` (integration tests catch real Axum extractor/header/route behavior; miss live Discord OAuth endpoints).
- **Approach:**
  1. Implement `POST /api/token` and `POST /.proxy/api/token` exchanging Discord `code` with Discord's OAuth2 token endpoint using live `RuntimeConfig` credentials, fetching `/users/@me` and `/users/@me/guilds` to verify the user belongs to an operator-configured `allowed_guild_ids` server (returning `403 Forbidden` otherwise), and returning `{ access_token, session_token, user }`.
  2. Implement HMAC-SHA256 `SessionClaims` (`typ: "session"`, `user_id`, `username`, `avatar`, `instance_id`, `exp` = 24h) with `#[serde(deny_unknown_fields)]` and `require_auth` Axum extractor rejecting missing, tampered, wrong-type, or expired Bearer tokens.
  3. Implement scoped HMAC `MediaClaims` (`typ: "media"`, `user_id`, `exp`) with `#[serde(deny_unknown_fields)]` per KTD3 for `/media/{media_token}/*` requests, and separate `admin_session_secret`-signed `AdminClaims` (`typ: "admin"`, `exp`) for `/admin/api/*`.
  4. Implement `assets.rs` serving built `web/dist/` static assets on `:8080` with an explicit `404` handler for `/admin` and `/admin/*` before the SPA fallback, and serving `/admin` plus static assets on `:8081`.
- **Execution note:** Implement HMAC token mint/verify and auth middleware test-first.
- **Patterns to follow:** `nao-me-prenda-janja` `src/auth.rs` (`Claims`, `mint()`, `verify()`, `require_auth()`) and `src/assets.rs`.
- **Test scenarios:**
  - Minting and verifying a session token round-trips `user_id` and `instance_id`; modified payload, wrong `typ`, or wrong secret fails verification (session/media tokens rejected by admin verifier and vice versa).
  - Expired session token and expired media token return `401 Unauthorized`.
  - Both `/api/token` and `/.proxy/api/token` exchange a code against a mock Discord server, verify guild membership against `allowed_guild_ids`, return `session_token` for allowed members, and return `403 Forbidden` for non-members.
  - `require_auth` rejects requests with missing or malformed `Authorization: Bearer` headers.
  - Public `:8080` router with `assets.rs` wired still returns `404` for `GET /admin` and `GET /admin/anything`.
- **Verification:** Unit and mock-server integration tests in `src/auth.rs` and `tests/api_integration.rs` pass cleanly.

### U3. Jellyfin Client, DeviceProfile, Streaming Proxy & ActiveEncodings Cleanup

- **Goal:** Build the non-admin Jellyfin client for Movies/TV browsing, custom `DeviceProfile` playback negotiation, streaming HLS/subtitle/poster proxy with M3U8 rewriting, and per-viewer `ActiveEncodings` cleanup.
- **Requirements:** R2, R5, R6, R7, R13 (KTD4, KTD6).
- **Dependencies:** U1, U2.
- **Files:** `src/jellyfin.rs`, `tests/api_integration.rs` (mock Jellyfin HTTP server tests catch real `DeviceProfile` JSON, M3U8 rewriting, allowlist rejection, and cleanup calls; miss live Jellyfin FFmpeg behavior verified in browser/Docker).
- **Approach:**
  1. Authenticate the single dedicated non-admin Jellyfin user via `POST /Users/AuthenticateByName` with `X-Emby-Authorization` header per viewer `DeviceId = discord-{user_id}` (caching `DeviceId -> AccessToken` in memory) plus a shared browse token, with singleflight 401 token refresh on expired/restarted Jellyfin sessions.
  2. Implement library browse/search endpoints (`GET /api/library/items`, `GET /api/library/series/{id}/seasons`, `GET /api/library/seasons/{id}/episodes`, `GET /api/library/search`) filtered to Movies and TV Shows visible to the service user, rewriting poster URLs to `/media/{media_token}/Items/{id}/Images/Primary`.
  3. Build `DeviceProfile` per KTD4 and KTD6: send `EnableDirectPlay: false` with an empty `DirectPlayProfiles` array, enforce HLS fMP4 (`mp4` segments, `AllowVideoStreamCopy = true`, HEVC conditional on client probe), request `.srt` as `DeliveryMethod: External` WebVTT, and exclude bitmap subtitles (`PGS`/`VobSub`) from burn-in.
  4. Implement serialized `POST /api/playback/start` using the viewer's `DeviceId = discord-{user_id}` token, calling `DELETE /Videos/ActiveEncodings` on any prior session for that viewer, capturing Jellyfin's server-generated `PlaySessionId` and effective `DeviceId` from `PlaybackInfo` / `TranscodingUrl`, and returning signed `/media/{media_token}/...` stream URL, audio track list, and subtitle track list (marking bitmap tracks disabled).
  5. Implement streaming pass-through `GET /media/{media_token}/{*path}` enforcing a case-insensitive upstream path allowlist (`/videos/...`, `/items/.../images/...`), stripping `api_key` from M3U8 segment URIs and `#EXT-X-MAP:URI="..."` attributes, rewriting relative playlist URIs through `/media/{media_token}/...`, and streaming segment bytes directly via `reqwest`.
- **Execution note:** Implement `DeviceProfile` builder, M3U8 rewriter, and path allowlist test-first.
- **Patterns to follow:** `AGENTS.md` Section 4 invariants and `Triển Khai Discord Activity Jellyfin.md` 4-step audio-switch flow.
- **Test scenarios:**
  - `DeviceProfile` JSON sets `EnableDirectPlay: false` with empty `DirectPlayProfiles`, sets HLS `mp4` container with `AllowVideoStreamCopy: true`, sets `.srt` to `External`, and toggles HEVC codec based on client flag.
  - M3U8 rewriter rewrites relative segment URIs, lowercase `/videos/{id}/master.m3u8` paths, query-bearing variant playlists, and `#EXT-X-MAP:URI="init.mp4?api_key=secret"` lines to `/media/{token}/...` with zero `api_key` leakage.
  - Media proxy accepts `/videos/...` and `/Videos/...` case-insensitively and rejects disallowed upstream paths (e.g., `/Users`, `/System/Configuration`, `..` traversal) with `403 Forbidden`.
  - Covers AE2. Calling `POST /api/playback/start` a second time for Viewer 1 with a new `AudioStreamIndex` invokes `DELETE /Videos/ActiveEncodings` with Jellyfin's previously returned `(DeviceId, PlaySessionId)` for Viewer 1 without touching Viewer 2's session.
  - Mock Jellyfin returning `401` triggers a single re-authentication and transparently retries the request.
- **Verification:** `cargo test` passes all `jellyfin.rs` unit tests and mock-Jellyfin integration tests.

### U4. Watch-Party WebSocket Sync Engine & Disconnect Grace Cleanup

- **Goal:** Implement the `/ws` room state machine for open-remote playback sync, participant presence, 35-second Ping/Pong keepalive, and 8-second disconnect grace cleanup of Jellyfin encodings.
- **Requirements:** R4, R8, R9, R10, R14 (KTD5).
- **Dependencies:** U1, U2, U3.
- **Files:** `src/ws.rs`, `tests/api_integration.rs` (WebSocket integration tests catch broadcast ordering, late-join snapshots, reconnect grace cancellation, and empty-room teardown; miss browser media element timing).
- **Approach:**
  1. Authenticate `/ws` exclusively via the first `AuthMsg` WebSocket frame carrying the HMAC `session_token` (no query-parameter tokens), join the room keyed by `Claims.instance_id`, and send an initial `RoomState` snapshot containing current media metadata, `{ duration_ms, playing, position_ms, updated_at_ms }`, `server_now_ms`, and connected participant list.
  2. Handle open-remote client messages (`SelectMedia`, `Play`, `Pause`, `Seek`, `ReturnToLibrary`) by updating authoritative room state, clamping computed live position to `duration_ms` (setting `playing: false` once elapsed time reaches EOF while preserving `item_id` for the end-of-playback state), and broadcasting `RoomState` with `server_now_ms` to all room members.
  3. On `ReturnToLibrary` or `SelectMedia` (new item), clean up existing encodings for viewers transitioning away; on WS disconnect, schedule an 8-second grace task that cancels if the same `user_id` reconnects and otherwise invokes `DELETE /Videos/ActiveEncodings` and removes the participant.
  4. When the last participant leaves a room (after grace), reset the room state and ensure zero tracked encodings remain for that `instance_id`.
  5. Spawn a 35-second Ping/Pong keepalive loop per connection to prevent Cloudflare/Discord proxy idle drops.
- **Execution note:** Implement room state transitions and disconnect-grace cleanup test-first.
- **Patterns to follow:** `nao-me-prenda-janja` `src/ws.rs` (`AuthMsg`, `ClientMsg`, `ServerMsg`, room broadcast, connection caps).
- **Test scenarios:**
  - Covers AE1. Viewer 3 joining a room with an active playing movie immediately receives `RoomState` with the current `item_id`, `playing: true`, and computed live position without altering Viewers 1–2.
  - Any participant sending `Pause`, `Seek`, or `SelectMedia` broadcasts the updated state to all connected peers in the same room and does not leak to other rooms.
  - Viewer disconnecting and reconnecting within 8 seconds cancels the pending `DELETE /Videos/ActiveEncodings` task.
  - Covers AE6. When the last viewer disconnects and does not reconnect within the grace window, `DELETE /Videos/ActiveEncodings` fires for all remaining room sessions and the room resets to empty.
  - Unauthenticated or invalid-token WS connection is closed immediately.
- **Verification:** `cargo test` passes all WebSocket sync and grace-cleanup integration tests.

### U5. Local-Only Admin API & React Activity + Admin SPA

- **Goal:** Build the local-only `/admin/api/*` endpoints with live config reload and the complete React/TypeScript/Vite frontend for both the Discord Activity (browse, player, soft sync, audio/subtitle switching, Next Episode overlay) and the local `/admin` settings page.
- **Requirements:** R1, R2, R3, R4, R5, R6, R8, R9, R10, R11, R12 (KTD1, KTD2, KTD5, KTD6, KTD7).
- **Dependencies:** U1, U2, U3, U4.
- **Files:** `src/admin.rs`, `web/package.json`, `web/vite.config.ts`, `web/tsconfig.json`, `web/index.html`, `web/src/main.tsx`, `web/src/App.tsx`, `web/src/lib/discord.ts`, `web/src/lib/api.ts`, `web/src/lib/sync.ts`, `web/src/lib/sync.test.ts`, `web/src/components/SetupRequired.tsx`, `web/src/components/LibraryBrowser.tsx`, `web/src/components/PlayerView.tsx`, `web/src/components/AdminPanel.tsx`, `tests/api_integration.rs`. (`sync.test.ts` catches 3-zone drift math and clock offset calculation; Chrome DevTools catches real `hls.js`, `.vtt`, and iframe layout.)
- **Approach:**
  1. Implement `src/admin.rs` mounted solely on `:8081`: `GET /admin/api/status`, `POST /admin/api/setup-password`, `POST /admin/api/login` (`admin_session_secret` HMAC token in `HttpOnly; SameSite=Strict` cookie), `GET/PUT /admin/api/config`, and `POST /admin/api/test-jellyfin`. Return a redacted `AdminConfigResponse` DTO (`has_discord_client_secret`, `has_jellyfin_password`, never exposing secrets or hashes) and treat blank/omitted secret fields on `PUT` as keeping existing stored values. On config save with changed Jellyfin settings, drain active encodings using the old `JellyfinClient` before swapping in the new client.
  2. Scaffold `web/` (React, TypeScript, Vite, `@discord/embedded-app-sdk`, `hls.js`, plus `vitest` with `"test": "vitest run"`) with a cinema-grade dark theater UI. On boot: if on `/admin`, render `AdminPanel`; otherwise fetch `GET /api/config` first, render `SetupRequired` if unconfigured, else run Discord SDK init (`ready()` → `encourageHardwareAcceleration()` → `authorize()` requesting `identify` + `guilds` → `POST /api/token` → `authenticate()` → `getActivityInstanceConnectedParticipants()`), showing a retryable error screen if Discord auth is rejected or returns `403`.
  3. Render the live room participant strip in a shared `App.tsx` header/shell so it stays visible alongside both `LibraryBrowser.tsx` (Movies & TV Shows Series → Season → Episode drill-down, search, loading/empty/Jellyfin-error states) and `PlayerView.tsx` without obscuring subtitles.
  4. Build `PlayerView.tsx` with `hls.js` (and native `<video playsInline>` HLS fallback for iOS WKWebView), semantic accessible custom controls (`role="slider"` scrubber, keyboard Space/Left/Right/Escape, >=44px touch targets, compact-viewport wrapping, and top-bar "Back to Library" wired to `ReturnToLibrary`) that send WS commands directly (never bound to `<video>` DOM events). Apply gated 3-zone soft sync in `sync.ts` (suspended while loading/buffering, switching audio, ended, or within a 5s post-seek cooldown), `NotAllowedError` autoplay "Join Audio" prompt, a "Reconnecting..." banner that re-runs `POST /api/playback/start` after >8s WS drops, independent `.vtt` subtitle selector (disabling bitmap PGS/VobSub tracks), 4-step audio switcher with in-flight spinner/error retry, and a generalized end-of-playback overlay ("Next Episode" when available, "Replay", and "Back to Library" wired to `ReturnToLibrary`).
  5. Build `AdminPanel.tsx` supporting first-run password setup, login, Discord credentials + `allowed_guild_ids`, Jellyfin connection form, live "Test Jellyfin Connection" button, and save confirmation.
- **Patterns to follow:** `AGENTS.md` Section 4 Discord SDK init order and `nao-me-prenda-janja` `web/` Vite + React setup; apply `design-taste-frontend` for dark theater UI polish.
- **Test scenarios:**
  - Admin API rejects unauthenticated `GET/PUT /admin/api/config` with `401`, redacts secrets in `GET`, preserves existing secrets when blank on `PUT`, allows first-run password setup once, and persists updated settings live without restart.
  - Updating Jellyfin credentials via `PUT /admin/api/config` calls `DELETE /Videos/ActiveEncodings` on active streams via the previous client before activating the new client.
  - `sync.ts` computes live target timestamp from `server_now_ms` offset, ignores drift <0.5s, nudges `playbackRate` between 0.5s and 2.5s, hard-seeks >2.5s, and suppresses corrections while buffering, switching audio, ended, or during the 5s post-seek cooldown.
  - Covers AE3. Selecting a `.srt`/`.vtt` subtitle track swaps the local `<track>` without sending a WS broadcast; bitmap tracks render disabled.
  - Covers AE4. Reaching the end of a TV episode shows "Next Episode", "Replay", and "Back to Library" locally; clicking "Next Episode" broadcasts `SelectMedia` for the next episode and clicking "Back to Library" broadcasts `ReturnToLibrary`.
  - Covers AE5. Opening the Activity when `GET /api/config` returns `configured: false` renders `SetupRequired` without initializing `DiscordSDK`.
- **Verification:** `cargo test` passes admin API tests, `cd web && npm test && npm run typecheck && npm run build` succeeds, and Chrome DevTools browser check confirms zero console/page errors on SetupRequired, `/admin`, and dual-port 404 isolation.

### U6. Multi-Stage Dockerfile, Compose Dual-Port Isolation & Env Template

- **Goal:** Package the built Vite SPA and Rust release binary into one slim multi-stage container with dual-port `compose.yaml` isolation (public `:8080` for tunnel, localhost/LAN `:8081` for `/admin`), persistent `/data` volume, and `.env.example`.
- **Requirements:** R11, R12, R13 (KTD1, KTD2).
- **Dependencies:** U1, U2, U3, U4, U5.
- **Files:** `Dockerfile`, `compose.yaml`, `.env.example`.
- **Approach:**
  1. Create a 3-stage `Dockerfile`: Node stage building `web/dist`, Rust release stage compiling `popcord` (embedding or copying `web/dist`), and a minimal Debian-slim runtime image exposing `8080` and `8081` with a `/health` healthcheck.
  2. Create `compose.yaml` mounting a named volume at `/data`, exposing `8080` for reverse proxy / `cloudflared`, binding `127.0.0.1:8081:8081` (or operator-configurable LAN bind) for `/admin`, running standalone on its default bridge network for local smoke verification with a commented external Jellyfin Docker network block for production attachment.
  3. Create `.env.example` documenting optional bootstrap env vars (`ADMIN_PASSWORD`, `PUBLIC_BIND_ADDR`, `ADMIN_BIND_ADDR`, `DATA_DIR`, and optional first-run `DISCORD_*`/`JELLYFIN_*` seed values).
- **Execution note:** This is packaging and deployment config; prefer Docker build and live `/health` + dual-port isolation smoke verification over unit coverage.
- **Patterns to follow:** `AGENTS.md` Section 3 & Section 7 container build and healthcheck conventions.
- **Test scenarios:** Test expectation: none -- container packaging and compose configuration verified via Docker build, `/health` check, and dual-port reachability smoke test.
- **Verification:** `docker compose up -d --build` builds cleanly, `docker compose ps` shows healthy, `GET http://localhost:8080/health` returns 200 OK, `GET http://localhost:8080/admin` returns 404, and `GET http://localhost:8081/admin` loads the admin UI.

---

## Verification Contract

| Check | Command / Action | Applies To | Done Signal |
|---|---|---|---|
| Rust unit & integration tests | `cargo test` | U1–U5 | All unit and mock-server integration tests pass (0 failures) |
| Rust lint | `cargo clippy --all-targets -- -D warnings` | U1–U5 | Zero warnings or errors |
| Frontend typecheck & build | `cd web && npm run typecheck && npm run build` | U5 | TypeScript clean; `web/dist` builds with zero errors |
| Frontend sync unit tests | `cd web && npm test` | U5 | 3-zone soft-sync & clock-offset unit tests pass |
| Single-container build & smoke | `docker compose up -d --build && docker compose ps` | U6 | Container healthy; `:8080/health` returns 200; `:8080/admin` returns 404; `:8081/admin` serves Admin UI |
| Local browser verification | Chrome DevTools (`browser` subagent) against running container | U5–U6 | `SetupRequired` screen on `:8080`, `/admin` password setup/login/config/Jellyfin test on `:8081`, and `:8080/admin` 404 isolation verified with 0 console/page errors |
| Live Discord iframe verification | Operator via `cloudflared tunnel` + Discord Developer Portal `/` mapping | U1–U6 | Post-auth Movies/TV browse, HLS fMP4 playback, `.vtt` subtitle toggle, audio switch, Next Episode overlay, and WS Ping/Pong frames verified in Discord Activity |
| Knowledge graph sync | `graphify update .` | All | `graphify-out/` updated after code changes |

---

## Definition of Done

- All Implementation Units `U1`–`U6` are complete and trace cleanly to `R1`–`R14` and `AE1`–`AE6`.
- Every check in the Verification Contract passes on the final tree.
- No abandoned experimental code, unused crates/npm packages, or debug leftovers remain in the diff.
- Live Jellyfin credentials, tokens, and internal URLs never appear in client responses, M3U8 playlists, or logs.
- `graphify update .` has refreshed the repo knowledge graph without committing local runtime artifacts (`.env`, `data/`, `target/`, `web/node_modules/`, `web/dist/`).

