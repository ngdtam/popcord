# Graph Report - nao-me-prenda-janja  (2026-12-17)

## Corpus Check
- Corpus is ~20,747 words - fits in a single context window. You may not need a graph.

## Summary
- 489 nodes · 1068 edges · 15 communities (12 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14

## God Nodes (most connected - your core abstractions)
1. `AppState` - 70 edges
2. `Sfu` - 22 edges
3. `ApiError` - 16 edges
4. `rtc_publish()` - 16 edges
5. `require_auth()` - 15 edges
6. `rtc_pull()` - 15 edges
7. `auth_token()` - 13 edges
8. `rtc_session_new()` - 13 edges
9. `Activity()` - 13 edges
10. `compilerOptions` - 13 edges

## Surprising Connections (you probably didn't know these)
- `stop_share()` --references--> `AppState`  [EXTRACTED]
  src/ws.rs → src/state.rs
- `serve()` --references--> `AppState`  [EXTRACTED]
  src/assets.rs → src/state.rs
- `index_response()` --references--> `AppState`  [EXTRACTED]
  src/assets.rs → src/state.rs
- `handle()` --calls--> `now_secs()`  [EXTRACTED]
  src/ws.rs → src/auth.rs
- `handle()` --calls--> `verify()`  [EXTRACTED]
  src/ws.rs → src/auth.rs

## Import Cycles
- None detected.

## Communities (15 total, 3 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (61): Claims, mint(), now_secs(), verify(), fetch_user(), base_url(), close_tracks(), force_close_track_chunk() (+53 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (53): @discord/embedded-app-sdk, react, CollapseIcon(), EyeIcon(), EyeOffIcon(), FullscreenIcon(), IconProps, ScreenShareIcon() (+45 more)

### Community 2 - "Community 2"
Cohesion: 0.05
Nodes (13): client_pc(), default_route_ip(), detect_public_ip(), MAX_SESSIONS_PER_USER, MAX_SESSIONS_TOTAL, publish_forward_subscribe(), PublishedTrack, register_av1() (+5 more)

### Community 3 - "Community 3"
Cohesion: 0.05
Nodes (28): Role, Member, Publisher, MAX_DEBUG_REPORTS_PER_MINUTE, MAX_RTC_CREATIONS_PER_USER_PER_MINUTE, MAX_RTC_CREATIONS_TOTAL_PER_MINUTE, MAX_RTC_SESSIONS_PER_USER, MAX_RTC_SESSIONS_TOTAL (+20 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (25): random_id(), ask(), ask_default(), ask_port(), AuthConfig, BuiltinRtcConfig, CloudflareConfig, Config (+17 more)

### Community 5 - "Community 5"
Cohesion: 0.07
Nodes (23): AuthMsg, cleanup(), ClientMsg, StopShare, Watching, handle(), MAX_WATCHING_IDS, MAX_WS_CONNECTIONS_PER_ROOM (+15 more)

### Community 6 - "Community 6"
Cohesion: 0.12
Nodes (21): request(), rtcCloseSession(), rtcNewSession(), rtcPublish(), rtcPull(), rtcRenegotiate(), rtcUnpull(), stopShare() (+13 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (24): @fontsource/noto-sans, react-dom, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react, dependencies (+16 more)

### Community 8 - "Community 8"
Cohesion: 0.13
Nodes (8): Assets, file_response(), index_response(), RELOAD_WITH_SHIM_V1, serve(), Cli, main(), router()

### Community 9 - "Community 9"
Cohesion: 0.13
Nodes (14): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+6 more)

### Community 10 - "Community 10"
Cohesion: 0.22
Nodes (4): HmacSha256, mac(), SESSION_TTL_SECS, sign()

### Community 11 - "Community 11"
Cohesion: 0.35
Nodes (9): BASE, LocalTrack, publish_tracks(), pull_tracks(), RemoteTrack, SessionDescription, TrackResult, tracks_new() (+1 more)

## Knowledge Gaps
- **15 isolated node(s):** `nao-me-prenda-janja`, `Member`, `Publisher`, `Cloudflare`, `Builtin` (+10 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 160 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AppState` connect `Community 0` to `Community 2`, `Community 3`, `Community 4`, `Community 5`, `Community 8`, `Community 11`, `Community 12`?**
  _High betweenness centrality (0.145) - this node is a cross-community bridge._
- **What connects `nao-me-prenda-janja`, `Member`, `Publisher` to the rest of the system?**
  _15 weakly-connected nodes found - possible missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06639427987742594 - nodes in this community are weakly interconnected._
- **Why does `Sfu` connect `Community 2` to `Community 0`, `Community 3`, `Community 12`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.058596491228070174 - nodes in this community are weakly interconnected._
- **Why does `Config` connect `Community 4` to `Community 0`, `Community 3`, `Community 12`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05499735589635114 - nodes in this community are weakly interconnected._