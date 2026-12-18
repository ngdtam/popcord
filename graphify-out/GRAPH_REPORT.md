# Graph Report - discord_movie_bot  (2026-12-18)

## Corpus Check
- 31 files · ~32,526 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .example 1)

## Summary
- 487 nodes · 1008 edges · 16 communities (14 shown, 2 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bfd5c8fd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- api.ts
- jellyfin.rs
- auth.rs
- api_integration.rs
- AppState
- ws.rs
- package.json
- Product Contract
- config.rs
- **Kiến trúc và Khả thi Triển khai Discord Activity Xem Phim 4K Từ Jellyfin Đóng gói 1 Container Docker**
- assets.rs
- popcord
- compilerOptions
- AGENTS.md — Popcord (Discord Jellyfin Activity)
- README.md
- popcord

## God Nodes (most connected - your core abstractions)
1. `AppState` - 45 edges
2. `ApiError` - 42 edges
3. `JellyfinClient` - 18 edges
4. `start_playback()` - 17 edges
5. `active_jellyfin_client()` - 14 edges
6. `parseJson()` - 14 edges
7. `RuntimeConfig` - 14 edges
8. `list_library_items()` - 13 edges
9. `search_library()` - 13 edges
10. `list_season_episodes()` - 13 edges

## Surprising Connections (you probably didn't know these)
- `U5. Local-Only Admin API & React Activity + Admin SPA` --references--> `AdminPanel()`  [INFERRED]
  docs/plans/2026-12-17-1536-feat-popcord-mvp-plan.md → web/src/components/AdminPanel.tsx
- `U5. Local-Only Admin API & React Activity + Admin SPA` --references--> `SetupRequired()`  [INFERRED]
  docs/plans/2026-12-17-1536-feat-popcord-mvp-plan.md → web/src/components/SetupRequired.tsx
- `playback_start_cleans_up_prior_encoding_rewrites_m3u8_and_recovers_from_401()` --calls--> `mint_session_token()`  [INFERRED]
  tests/api_integration.rs → src/auth.rs
- `websocket_sync_late_join_and_disconnect_grace_cleanup()` --calls--> `mint_session_token()`  [INFERRED]
  tests/api_integration.rs → src/auth.rs
- `configured_state()` --references--> `AppState`  [EXTRACTED]
  tests/api_integration.rs → src/state.rs

## Import Cycles
- 2-file cycle: `src/jellyfin.rs -> src/state.rs -> src/jellyfin.rs`
- 2-file cycle: `src/config.rs -> src/lib.rs -> src/config.rs`
- 3-file cycle: `src/jellyfin.rs -> src/lib.rs -> src/state.rs -> src/jellyfin.rs`
- 3-file cycle: `src/config.rs -> src/lib.rs -> src/state.rs -> src/config.rs`
- 3-file cycle: `src/auth.rs -> src/state.rs -> src/jellyfin.rs -> src/auth.rs`
- 4-file cycle: `src/auth.rs -> src/lib.rs -> src/state.rs -> src/jellyfin.rs -> src/auth.rs`

## Communities (16 total, 2 thin omitted)

### Community 0 - "api.ts"
Cohesion: 0.06
Nodes (62): U5. Local-Only Admin API & React Activity + Admin SPA, react, ActivityApp(), App(), AdminPanel(), handleAuthSubmit(), handleSave(), handleTestJellyfin() (+54 more)

### Community 1 - "jellyfin.rs"
Cohesion: 0.10
Nodes (32): AuthSession, mint_media_token(), active_jellyfin_client(), allowlist_accepts_case_insensitive_videos_and_images_and_blocks_traversal(), AudioTrack, build_device_profile(), CachedToken, device_profile_disables_direct_play_enforces_fmp4_and_toggles_hevc() (+24 more)

### Community 2 - "auth.rs"
Cohesion: 0.07
Nodes (32): ADMIN_COOKIE_NAME, AdminClaims, DiscordGuild, DiscordTokenResponse, DiscordUser, exchange_token(), expired_tokens_are_rejected(), extract_cookie() (+24 more)

### Community 3 - "api_integration.rs"
Cohesion: 0.08
Nodes (17): admin_router(), health(), media_token_is_redacted_from_logged_paths(), not_found(), public_config(), public_config_unconfigured_and_admin_returns_404(), public_router(), PublicConfigResponse (+9 more)

### Community 4 - "AppState"
Cohesion: 0.14
Nodes (20): AdminConfigResponse, AdminConfigUpdateRequest, AdminStatusResponse, cookie_header(), get_config(), login(), logout(), PasswordRequest (+12 more)

### Community 5 - "ws.rs"
Cohesion: 0.09
Nodes (23): now_ms(), stop_viewer_encoding(), AUTH_TIMEOUT, clamp_position(), ClientMsg, Auth, Pause, Play (+15 more)

### Community 6 - "package.json"
Cohesion: 0.08
Nodes (30): @discord/embedded-app-sdk, hls.js, react-dom, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react (+22 more)

### Community 7 - "Product Contract"
Cohesion: 0.06
Nodes (30): Acceptance Examples, Actors, Deferred Implementation Notes, Definition of Done, Dependencies & Assumptions, Goal Capsule, High-Level Technical Design, Implementation Units (+22 more)

### Community 8 - "config.rs"
Cohesion: 0.07
Nodes (11): admin_password_supports_env_override_and_argon2_hash(), constant_time_eq(), EnvBootstrap, generate_secret(), hash_admin_password(), missing_config_creates_unconfigured_file_with_secrets_and_0600_perms(), RuntimeConfig, saved_admin_values_survive_restart_even_when_bootstrap_env_vars_present() (+3 more)

### Community 9 - "**Kiến trúc và Khả thi Triển khai Discord Activity Xem Phim 4K Từ Jellyfin Đóng gói 1 Container Docker**"
Cohesion: 0.09
Nodes (22): **1\. Mức độ đơn giản hóa khi hạ phạm vi xuống 1080p .mkv \+ .srt**, **2\. Đánh giá phương án bỏ qua Jellyfin (Kết nối trực tiếp Radarr/Sonarr)**, **3\. So sánh 3 lựa chọn nguồn phim cho nhu cầu 1080p .mkv \+ .srt**, **Chiến lược Phát 4K: Ép HLS fMP4 Direct Stream Thay vì Direct Play MKV**, **Chiến lược Đóng gói Multi-Stage Dockerfile**, **Chuyển đổi Đa luồng Âm thanh (Multi-Audio Track Switching)**, **Cơ chế Phát Video 4K, Chuyển Luồng Âm thanh và Render Phụ đề (.srt, .ass/.ssa)**, **Cơ chế Xác thực, Bảo mật Proxy và Kết nối Jellyfin** (+14 more)

### Community 10 - "assets.rs"
Cohesion: 0.33
Nodes (6): content_type_for(), file_response(), serve_admin_spa(), serve_from_dir(), serve_public_spa(), static_dir()

### Community 11 - "popcord"
Cohesion: 0.12
Nodes (16): path, required, ADMIN_BIND_ADDR, DATA_DIR, PUBLIC_BIND_ADDR, build, container_name, env_file (+8 more)

### Community 12 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+6 more)

### Community 13 - "AGENTS.md — Popcord (Discord Jellyfin Activity)"
Cohesion: 0.20
Nodes (9): 1. Knowledge base first: graphify, 2. Ponytail mode (always on, level: full), 3. Project map, 4. Invariants (do not break), 5. Skills & MCP (load when relevant), 6. Capture problems, decisions, and feature specs, 7. Verify before you say "done", 8. Git commits (+1 more)

## Knowledge Gaps
- **12 isolated node(s):** `popcord`, `Forbidden`, `Internal`, `Unauthorized`, `Auth` (+7 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 159 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AppState` connect `AppState` to `jellyfin.rs`, `auth.rs`, `api_integration.rs`, `ws.rs`, `config.rs`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **What connects `popcord`, `Forbidden`, `Internal` to the rest of the system?**
  _12 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `api.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05647517039922103 - nodes in this community are weakly interconnected._
- **Why does `ApiError` connect `auth.rs` to `jellyfin.rs`, `AppState`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `jellyfin.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Why does `Implementation Units` connect `Product Contract` to `api.ts`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `auth.rs` be split into smaller, more focused modules?**
  _Cohesion score 0.06988120195667366 - nodes in this community are weakly interconnected._