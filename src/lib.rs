pub mod admin;
pub mod assets;
pub mod auth;
pub mod config;
pub mod error;
pub mod jellyfin;
pub mod state;
pub mod ws;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Serialize;
use tower_http::trace::{DefaultOnResponse, TraceLayer};
use tracing::Level;

use crate::state::AppState;

#[derive(Debug, Serialize)]
pub struct PublicConfigResponse {
    pub configured: bool,
    pub discord_client_id: Option<String>,
}

pub fn redact_uri_path(path: &str) -> String {
    if let Some(rest) = path.strip_prefix("/media/") {
        if let Some((_, tail)) = rest.split_once('/') {
            return format!("/media/<redacted>/{tail}");
        }
        return "/media/<redacted>".to_string();
    }
    path.to_string()
}

pub fn public_router(state: AppState) -> Router {
    let trace = TraceLayer::new_for_http()
        .make_span_with(|req: &axum::http::Request<_>| {
            let safe_path = redact_uri_path(req.uri().path());
            tracing::info_span!("http", method = %req.method(), path = %safe_path)
        })
        .on_response(DefaultOnResponse::new().level(Level::INFO));

    Router::new()
        .route("/health", get(health))
        .route("/api/config", get(public_config))
        .route("/api/token", post(auth::exchange_token))
        .route("/.proxy/api/token", post(auth::exchange_token))
        .route("/api/library/items", get(jellyfin::list_library_items))
        .route("/api/library/search", get(jellyfin::search_library))
        .route(
            "/api/library/series/{series_id}/seasons",
            get(jellyfin::list_series_seasons),
        )
        .route(
            "/api/library/seasons/{season_id}/episodes",
            get(jellyfin::list_season_episodes),
        )
        .route("/api/playback/start", post(jellyfin::start_playback))
        .route("/media/{media_token}/{*path}", get(jellyfin::proxy_media))
        .route("/ws", get(ws::ws_handler))
        .route(
            "/admin",
            get(not_found).post(not_found).put(not_found).delete(not_found),
        )
        .route(
            "/admin/{*path}",
            get(not_found).post(not_found).put(not_found).delete(not_found),
        )
        .fallback(assets::serve_public_spa)
        .layer(trace)
        .with_state(state)
}

pub fn admin_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/admin/api/status", get(admin::status))
        .route("/admin/api/setup-password", post(admin::setup_password))
        .route("/admin/api/login", post(admin::login))
        .route("/admin/api/logout", post(admin::logout))
        .route(
            "/admin/api/config",
            get(admin::get_config).put(admin::update_config),
        )
        .route("/admin/api/test-jellyfin", post(admin::test_jellyfin))
        .fallback(assets::serve_admin_spa)
        .with_state(state)
}

async fn health() -> StatusCode {
    StatusCode::OK
}

async fn not_found() -> StatusCode {
    StatusCode::NOT_FOUND
}

async fn public_config(State(state): State<AppState>) -> Json<PublicConfigResponse> {
    let cfg = state.config.read().await;
    let configured = cfg.is_configured();
    Json(PublicConfigResponse {
        configured,
        discord_client_id: if configured {
            cfg.discord_client_id.clone()
        } else {
            None
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tempfile::tempdir;
    use tower::ServiceExt;

    use crate::config::{EnvBootstrap, RuntimeConfig};

    #[test]
    fn media_token_is_redacted_from_logged_paths() {
        assert_eq!(
            redact_uri_path("/media/secret-hmac-token/videos/123/master.m3u8"),
            "/media/<redacted>/videos/123/master.m3u8"
        );
        assert_eq!(redact_uri_path("/api/config"), "/api/config");
    }

    #[tokio::test]
    async fn public_config_unconfigured_and_admin_returns_404() {
        let dir = tempdir().unwrap();
        let cfg = RuntimeConfig::load_or_init(dir.path(), &EnvBootstrap::default()).unwrap();
        let app = public_router(AppState::new(dir.path().to_path_buf(), None, cfg));

        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/config")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = resp.into_body().collect().await.unwrap().to_bytes();
        let body: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(body["configured"], false);
        assert!(body["discord_client_id"].is_null());
        assert!(body.get("jellyfin_internal_url").is_none());
        assert!(body.get("session_secret").is_none());

        for admin_path in ["/admin", "/admin/api/config", "/admin/anything"] {
            let resp = app
                .clone()
                .oneshot(
                    Request::builder()
                        .uri(admin_path)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(resp.status(), StatusCode::NOT_FOUND, "path {admin_path}");
        }
    }
}
