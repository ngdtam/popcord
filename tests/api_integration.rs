use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::header::{AUTHORIZATION, COOKIE, SET_COOKIE};
use axum::http::{HeaderMap, Request, StatusCode};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tempfile::tempdir;
use tokio::net::TcpListener;
use tokio_tungstenite::tungstenite::Message;
use tower::ServiceExt;

use popcord::auth::mint_session_token;
use popcord::config::{EnvBootstrap, RuntimeConfig};
use popcord::state::AppState;
use popcord::{admin_router, public_router};

async fn spawn_router(router: Router) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        axum::serve(listener, router).await.unwrap();
    });
    format!("http://{addr}")
}

#[derive(Clone, Default)]
struct MockJellyfinState {
    deleted_encodings: Arc<Mutex<Vec<(String, String)>>>,
    playback_info_bodies: Arc<Mutex<Vec<Value>>>,
    auth_calls: Arc<Mutex<usize>>,
    next_session_num: Arc<Mutex<usize>>,
    fail_once_401: Arc<Mutex<bool>>,
}

fn mock_jellyfin_router(state: MockJellyfinState) -> Router {
    Router::new()
        .route(
            "/Users/AuthenticateByName",
            post(|State(st): State<MockJellyfinState>| async move {
                let mut count = st.auth_calls.lock().unwrap();
                *count += 1;
                Json(json!({
                    "AccessToken": format!("jf-tok-{}", *count),
                    "User": { "Id": "jf-user-1" }
                }))
            }),
        )
        .route(
            "/Items/{id}/PlaybackInfo",
            post(
                |State(st): State<MockJellyfinState>, headers: HeaderMap, Json(body): Json<Value>| async move {
                    if let Ok(mut fail) = st.fail_once_401.lock() {
                        if *fail {
                            *fail = false;
                            return (StatusCode::UNAUTHORIZED, Json(json!({}))).into_response();
                        }
                    }
                    st.playback_info_bodies.lock().unwrap().push(body);
                    let mut n = st.next_session_num.lock().unwrap();
                    *n += 1;
                    let ps_id = format!("ps-{}", *n);
                    let auth = headers
                        .get("Authorization")
                        .and_then(|v| v.to_str().ok())
                        .unwrap_or("");
                    let dev_id = auth
                        .split("DeviceId=\"")
                        .nth(1)
                        .and_then(|s| s.split('"').next())
                        .unwrap_or("unknown");
                    use axum::response::IntoResponse;
                    (
                        StatusCode::OK,
                        Json(json!({
                            "PlaySessionId": ps_id,
                            "MediaSources": [{
                                "Id": "ms-1",
                                "RunTimeTicks": 600_000_000u64,
                                "TranscodingUrl": format!("/videos/item-1/master.m3u8?DeviceId={dev_id}&PlaySessionId={ps_id}&api_key=LEAKED"),
                                "MediaStreams": [
                                    { "Type": "Audio", "Index": 1, "DisplayTitle": "English AAC", "Language": "eng", "Codec": "aac", "IsDefault": true },
                                    { "Type": "Audio", "Index": 2, "DisplayTitle": "Japanese AAC", "Language": "jpn", "Codec": "aac", "IsDefault": false },
                                    { "Type": "Subtitle", "Index": 3, "DisplayTitle": "English SRT", "Language": "eng", "Codec": "subrip" },
                                    { "Type": "Subtitle", "Index": 4, "DisplayTitle": "English PGS", "Language": "eng", "Codec": "pgssub" }
                                ]
                            }]
                        })),
                    )
                        .into_response()
                },
            ),
        )
        .route(
            "/Videos/ActiveEncodings",
            delete(
                |State(st): State<MockJellyfinState>,
                 Query(q): Query<HashMap<String, String>>| async move {
                    let dev = q.get("DeviceId").cloned().unwrap_or_default();
                    let ps = q.get("PlaySessionId").cloned().unwrap_or_default();
                    st.deleted_encodings.lock().unwrap().push((dev, ps));
                    StatusCode::NO_CONTENT
                },
            ),
        )
        .route(
            "/videos/item-1/master.m3u8",
            get(|| async {
                (
                    [(axum::http::header::CONTENT_TYPE, "application/vnd.apple.mpegurl")],
                    "#EXTM3U\n#EXT-X-MAP:URI=\"init.mp4?api_key=TOPSECRET&PlaySessionId=ps-1\"\nseg0.mp4?api_key=TOPSECRET\n",
                )
            }),
        )
        .with_state(state)
}

fn configured_state(dir: &std::path::Path, jf_url: &str, discord_base: &str) -> AppState {
    let mut cfg = RuntimeConfig::load_or_init(dir, &EnvBootstrap::default()).unwrap();
    cfg.discord_client_id = Some("cid-123".into());
    cfg.discord_client_secret = Some("csec-456".into());
    cfg.allowed_guild_ids = vec!["guild-ok".into()];
    cfg.jellyfin_internal_url = Some(jf_url.into());
    cfg.jellyfin_username = Some("popcord-svc".into());
    cfg.jellyfin_password = Some("svc-pass".into());
    cfg.save_atomic(dir).unwrap();

    let mut state = AppState::new(dir.to_path_buf(), None, cfg);
    state.discord_api_base = discord_base.to_string();
    state.disconnect_grace_duration = Duration::from_millis(120);
    state
}

#[tokio::test]
async fn discord_token_exchange_enforces_guild_allowlist_on_both_paths() {
    let mock_discord = Router::new()
        .route(
            "/oauth2/token",
            post(|body: String| async move {
                if body.contains("code=allowed-code") {
                    Json(json!({ "access_token": "tok-allowed" }))
                } else {
                    Json(json!({ "access_token": "tok-stranger" }))
                }
            }),
        )
        .route(
            "/users/@me",
            get(|| async {
                Json(json!({ "id": "u1", "username": "alice", "global_name": "Alice", "avatar": null }))
            }),
        )
        .route(
            "/users/@me/guilds",
            get(|headers: HeaderMap| async move {
                let auth = headers
                    .get(AUTHORIZATION)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("");
                if auth.contains("tok-allowed") {
                    Json(json!([{ "id": "guild-ok" }]))
                } else {
                    Json(json!([{ "id": "guild-other" }]))
                }
            }),
        );
    let discord_url = spawn_router(mock_discord).await;

    let dir = tempdir().unwrap();
    let state = configured_state(dir.path(), "http://127.0.0.1:1", &discord_url);
    let app = public_router(state);

    for path in ["/api/token", "/.proxy/api/token"] {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(path)
                    .header("content-type", "application/json")
                    .body(Body::from(
                        json!({ "code": "allowed-code", "instance_id": "room-1" }).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "path {path}");
        let body: Value =
            serde_json::from_slice(&resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
        assert!(body["session_token"].as_str().is_some());
        assert!(body["media_token"].as_str().is_some());
    }

    let denied = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/token")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({ "code": "stranger-code", "instance_id": "room-1" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn playback_start_cleans_up_prior_encoding_rewrites_m3u8_and_recovers_from_401() {
    let jf_state = MockJellyfinState::default();
    let jf_url = spawn_router(mock_jellyfin_router(jf_state.clone())).await;
    let dir = tempdir().unwrap();
    let state = configured_state(dir.path(), &jf_url, "http://127.0.0.1:1");
    let secret = state.config.read().await.session_secret.clone();

    let v1_token =
        mint_session_token("u1".into(), "Alice".into(), None, "room-1".into(), &secret).unwrap();
    let v2_token =
        mint_session_token("u2".into(), "Bob".into(), None, "room-1".into(), &secret).unwrap();
    let app = public_router(state);

    // Viewer 1 starts playback (ps-1), Viewer 2 starts playback (ps-2).
    let start_req = |tok: &str, audio: i32| {
        Request::builder()
            .method("POST")
            .uri("/api/playback/start")
            .header(AUTHORIZATION, format!("Bearer {tok}"))
            .header("content-type", "application/json")
            .body(Body::from(
                json!({ "item_id": "item-1", "audio_stream_index": audio, "hevc_supported": false })
                    .to_string(),
            ))
            .unwrap()
    };

    let r1 = app.clone().oneshot(start_req(&v1_token, 1)).await.unwrap();
    assert_eq!(r1.status(), StatusCode::OK);
    let b1: Value =
        serde_json::from_slice(&r1.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let stream_url = b1["stream_url"].as_str().unwrap().to_string();
    assert!(!stream_url.contains("api_key"));
    assert_eq!(b1["subtitle_tracks"][0]["supported"], true);
    assert_eq!(b1["subtitle_tracks"][1]["supported"], false);

    let r2 = app.clone().oneshot(start_req(&v2_token, 1)).await.unwrap();
    assert_eq!(r2.status(), StatusCode::OK);

    // Force a 401 on Jellyfin to verify singleflight re-auth + retry, while switching Viewer 1 audio.
    *jf_state.fail_once_401.lock().unwrap() = true;
    let r1_switch = app.clone().oneshot(start_req(&v1_token, 2)).await.unwrap();
    assert_eq!(r1_switch.status(), StatusCode::OK);

    let deleted = jf_state.deleted_encodings.lock().unwrap().clone();
    assert_eq!(deleted, vec![("discord-u1".to_string(), "ps-1".to_string())]);

    let playback_bodies = jf_state.playback_info_bodies.lock().unwrap().clone();
    assert!(!playback_bodies.is_empty());
    assert_eq!(playback_bodies[0]["AllowVideoStreamCopy"], true);
    assert_eq!(playback_bodies[0]["AllowAudioStreamCopy"], false);
    assert_eq!(playback_bodies[0]["MaxStreamingBitrate"], 6_000_000);
    assert_eq!(
        playback_bodies[0]["DeviceProfile"]["MaxStreamingBitrate"],
        6_000_000
    );

    // Fetch proxied playlist and verify api_key stripping & EXT-X-MAP rewrite.
    let m3u8_resp = app
        .clone()
        .oneshot(Request::builder().uri(&stream_url).body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(m3u8_resp.status(), StatusCode::OK);
    let m3u8_text = String::from_utf8(
        m3u8_resp
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec(),
    )
    .unwrap();
    assert!(!m3u8_text.contains("TOPSECRET"));
    assert!(m3u8_text.contains("#EXT-X-MAP:URI=\"/media/"));

    // Disallowed upstream path returns 403.
    let media_tok = stream_url.split('/').nth(2).unwrap();
    let forbidden = app
        .oneshot(
            Request::builder()
                .uri(format!("/media/{media_tok}/Users/Me"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(forbidden.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn websocket_sync_late_join_and_disconnect_grace_cleanup() {
    let jf_state = MockJellyfinState::default();
    let jf_url = spawn_router(mock_jellyfin_router(jf_state.clone())).await;
    let dir = tempdir().unwrap();
    let state = configured_state(dir.path(), &jf_url, "http://127.0.0.1:1");
    let secret = state.config.read().await.session_secret.clone();

    let v1_token =
        mint_session_token("u1".into(), "Alice".into(), None, "room-ws".into(), &secret).unwrap();
    let v2_token =
        mint_session_token("u2".into(), "Bob".into(), None, "room-ws".into(), &secret).unwrap();

    // Seed an active encoding for u1 so we can observe grace-period cleanup.
    state.active_encodings.write().await.insert(
        "u1".into(),
        popcord::state::ActiveEncoding {
            user_id: "u1".into(),
            instance_id: "room-ws".into(),
            device_id: "discord-u1".into(),
            play_session_id: "ps-ws-1".into(),
        },
    );

    let base_url = spawn_router(public_router(state.clone())).await;
    let ws_url = format!("{}/ws", base_url.replace("http://", "ws://"));

    // Invalid token closes immediately.
    let (mut bad_ws, _) = tokio_tungstenite::connect_async(&ws_url).await.unwrap();
    bad_ws
        .send(Message::Text(
            json!({ "type": "auth", "token": "bad.token" })
                .to_string()
                .into(),
        ))
        .await
        .unwrap();
    let next = bad_ws.next().await;
    assert!(matches!(next, None | Some(Ok(Message::Close(_)))));

    // Viewer 1 authenticates and selects a movie.
    let (mut ws1, _) = tokio_tungstenite::connect_async(&ws_url).await.unwrap();
    ws1.send(Message::Text(
        json!({ "type": "auth", "token": v1_token }).to_string().into(),
    ))
    .await
    .unwrap();
    let _initial = ws1.next().await.unwrap().unwrap();

    ws1.send(Message::Text(
        json!({
            "type": "select_media",
            "item_id": "m1",
            "title": "Inception",
            "media_type": "Movie",
            "duration_ms": 600_000
        })
        .to_string()
        .into(),
    ))
    .await
    .unwrap();
    let _selected = ws1.next().await.unwrap().unwrap();

    // Viewer 2 joins late and immediately gets the active movie snapshot.
    let (mut ws2, _) = tokio_tungstenite::connect_async(&ws_url).await.unwrap();
    ws2.send(Message::Text(
        json!({ "type": "auth", "token": v2_token }).to_string().into(),
    ))
    .await
    .unwrap();
    let snap_msg = ws2.next().await.unwrap().unwrap();
    let snap: Value = serde_json::from_str(snap_msg.to_text().unwrap()).unwrap();
    assert_eq!(snap["type"], "room_state");
    assert_eq!(snap["playback"]["item_id"], "m1");
    assert_eq!(snap["playback"]["playing"], true);
    assert_eq!(snap["participants"].as_array().unwrap().len(), 2);

    // Both viewers disconnect -> after grace period, u1's encoding is cleaned up and room resets.
    ws1.close(None).await.unwrap();
    ws2.close(None).await.unwrap();
    tokio::time::sleep(Duration::from_millis(260)).await;

    let deleted = jf_state.deleted_encodings.lock().unwrap().clone();
    assert_eq!(deleted, vec![("discord-u1".to_string(), "ps-ws-1".to_string())]);
    assert!(state.rooms.read().await.is_empty());
}

#[tokio::test]
async fn admin_api_setup_redaction_partial_update_and_encoding_drain() {
    let jf_state = MockJellyfinState::default();
    let jf_url = spawn_router(mock_jellyfin_router(jf_state.clone())).await;
    let dir = tempdir().unwrap();
    let state = configured_state(dir.path(), &jf_url, "http://127.0.0.1:1");
    // Prime Jellyfin client & an active encoding so updating Jellyfin config triggers drain.
    let _ = popcord::jellyfin::active_jellyfin_client(&state)
        .await
        .unwrap();
    state.active_encodings.write().await.insert(
        "u1".into(),
        popcord::state::ActiveEncoding {
            user_id: "u1".into(),
            instance_id: "room-1".into(),
            device_id: "discord-u1".into(),
            play_session_id: "ps-admin-1".into(),
        },
    );

    let app = admin_router(state.clone());

    // Unauthenticated GET /admin/api/config -> 401.
    let unauth = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin/api/config")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);

    // First-run password setup succeeds once, fails second time.
    let setup = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/api/setup-password")
                .header("content-type", "application/json")
                .body(Body::from(json!({ "password": "strong-password-1" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(setup.status(), StatusCode::OK);
    let set_cookie = setup
        .headers()
        .get(SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .to_string();
    assert!(set_cookie.contains("HttpOnly"));
    assert!(set_cookie.contains("SameSite=Strict"));
    let cookie_pair = set_cookie.split(';').next().unwrap().to_string();

    let setup_again = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/api/setup-password")
                .header("content-type", "application/json")
                .body(Body::from(json!({ "password": "another-password" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(setup_again.status(), StatusCode::FORBIDDEN);

    // GET /admin/api/config redacts secrets.
    let get_cfg = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin/api/config")
                .header(COOKIE, &cookie_pair)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_cfg.status(), StatusCode::OK);
    let dto: Value =
        serde_json::from_slice(&get_cfg.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(dto["has_discord_client_secret"], true);
    assert_eq!(dto["has_jellyfin_password"], true);
    assert!(dto.get("discord_client_secret").is_none());
    assert!(dto.get("jellyfin_password").is_none());
    assert!(dto.get("session_secret").is_none());

    // PUT /admin/api/config with blank secrets preserves them and drains old Jellyfin encodings on URL change.
    let put_cfg = app
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/admin/api/config")
                .header(COOKIE, &cookie_pair)
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "discord_client_id": "cid-123",
                        "discord_client_secret": "",
                        "allowed_guild_ids": ["guild-ok"],
                        "jellyfin_internal_url": "http://jellyfin-new:8096",
                        "jellyfin_username": "popcord-svc",
                        "jellyfin_password": ""
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(put_cfg.status(), StatusCode::OK);

    let cfg = state.config.read().await;
    assert_eq!(cfg.discord_client_secret.as_deref(), Some("csec-456"));
    assert_eq!(cfg.jellyfin_password.as_deref(), Some("svc-pass"));

    let deleted = jf_state.deleted_encodings.lock().unwrap().clone();
    assert_eq!(
        deleted,
        vec![("discord-u1".to_string(), "ps-admin-1".to_string())]
    );
}
