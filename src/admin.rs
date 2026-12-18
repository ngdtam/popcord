use axum::extract::State;
use axum::http::header::{COOKIE, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::IntoResponse;
use axum::Json;
use serde::{Deserialize, Serialize};

use crate::auth::{
    mint_admin_token, verify_admin_token, AdminSession, ADMIN_COOKIE_NAME, SESSION_TTL_SECS,
};
use crate::config::hash_admin_password;
use crate::error::ApiError;
use crate::jellyfin::{stop_all_encodings_with_client, JellyfinClient};
use crate::state::AppState;

#[derive(Debug, Serialize)]
pub struct AdminStatusResponse {
    pub has_password: bool,
    pub using_env_password: bool,
    pub authenticated: bool,
    pub configured: bool,
}

#[derive(Debug, Deserialize)]
pub struct PasswordRequest {
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct AdminConfigResponse {
    pub discord_client_id: Option<String>,
    pub has_discord_client_secret: bool,
    pub discord_public_key: Option<String>,
    pub allowed_guild_ids: Vec<String>,
    pub jellyfin_internal_url: Option<String>,
    pub jellyfin_username: Option<String>,
    pub has_jellyfin_password: bool,
    pub configured: bool,
}

#[derive(Debug, Deserialize)]
pub struct AdminConfigUpdateRequest {
    pub discord_client_id: Option<String>,
    pub discord_client_secret: Option<String>,
    pub discord_public_key: Option<String>,
    #[serde(default)]
    pub allowed_guild_ids: Vec<String>,
    pub jellyfin_internal_url: Option<String>,
    pub jellyfin_username: Option<String>,
    pub jellyfin_password: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TestJellyfinRequest {
    pub jellyfin_internal_url: Option<String>,
    pub jellyfin_username: Option<String>,
    pub jellyfin_password: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct TestJellyfinResponse {
    pub ok: bool,
    pub jellyfin_user_id: String,
}

fn cookie_header(token: &str, max_age: u64) -> HeaderValue {
    HeaderValue::from_str(&format!(
        "{ADMIN_COOKIE_NAME}={token}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age={max_age}"
    ))
    .unwrap()
}

pub async fn status(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Json<AdminStatusResponse> {
    let cfg = state.config.read().await;
    let env_pw = state.admin_password_env.as_deref();
    let authenticated = headers
        .get(COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|raw| {
            raw.split(';').find_map(|pair| {
                let (k, v) = pair.trim().split_once('=')?;
                (k == ADMIN_COOKIE_NAME).then(|| v.to_string())
            })
        })
        .is_some_and(|tok| verify_admin_token(&tok, &cfg.admin_session_secret).is_ok());

    Json(AdminStatusResponse {
        has_password: cfg.has_admin_password(env_pw),
        using_env_password: env_pw.is_some(),
        authenticated,
        configured: cfg.is_configured(),
    })
}

pub async fn setup_password(
    State(state): State<AppState>,
    Json(req): Json<PasswordRequest>,
) -> Result<impl IntoResponse, ApiError> {
    let mut cfg = state.config.write().await;
    if cfg.has_admin_password(state.admin_password_env.as_deref()) {
        return Err(ApiError::forbidden("admin password is already configured"));
    }
    let hash = hash_admin_password(&req.password).map_err(ApiError::bad_request)?;
    cfg.admin_password_hash = Some(hash);
    cfg.save_atomic(&state.data_dir)
        .map_err(ApiError::internal)?;
    let token = mint_admin_token(&cfg.admin_session_secret)?;

    let mut headers = HeaderMap::new();
    headers.insert(SET_COOKIE, cookie_header(&token, SESSION_TTL_SECS));
    Ok((StatusCode::OK, headers, Json(serde_json::json!({ "ok": true }))))
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<PasswordRequest>,
) -> Result<impl IntoResponse, ApiError> {
    let cfg = state.config.read().await;
    if !cfg.verify_admin_password(&req.password, state.admin_password_env.as_deref()) {
        return Err(ApiError::unauthorized("invalid admin password"));
    }
    let token = mint_admin_token(&cfg.admin_session_secret)?;
    let mut headers = HeaderMap::new();
    headers.insert(SET_COOKIE, cookie_header(&token, SESSION_TTL_SECS));
    Ok((StatusCode::OK, headers, Json(serde_json::json!({ "ok": true }))))
}

pub async fn logout() -> impl IntoResponse {
    let mut headers = HeaderMap::new();
    headers.insert(SET_COOKIE, cookie_header("", 0));
    (StatusCode::OK, headers, Json(serde_json::json!({ "ok": true })))
}

pub async fn get_config(
    State(state): State<AppState>,
    _admin: AdminSession,
) -> Json<AdminConfigResponse> {
    let cfg = state.config.read().await;
    Json(AdminConfigResponse {
        discord_client_id: cfg.discord_client_id.clone(),
        has_discord_client_secret: cfg
            .discord_client_secret
            .as_deref()
            .is_some_and(|s| !s.is_empty()),
        discord_public_key: cfg.discord_public_key.clone(),
        allowed_guild_ids: cfg.allowed_guild_ids.clone(),
        jellyfin_internal_url: cfg.jellyfin_internal_url.clone(),
        jellyfin_username: cfg.jellyfin_username.clone(),
        has_jellyfin_password: cfg
            .jellyfin_password
            .as_deref()
            .is_some_and(|s| !s.is_empty()),
        configured: cfg.is_configured(),
    })
}

pub async fn update_config(
    State(state): State<AppState>,
    _admin: AdminSession,
    Json(req): Json<AdminConfigUpdateRequest>,
) -> Result<Json<AdminConfigResponse>, ApiError> {
    let clean = |opt: Option<String>| {
        opt.map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    };

    let (jellyfin_changed, resp) = {
        let mut cfg = state.config.write().await;
        let old_jf = (
            cfg.jellyfin_internal_url.clone(),
            cfg.jellyfin_username.clone(),
            cfg.jellyfin_password.clone(),
        );

        cfg.discord_client_id = clean(req.discord_client_id);
        if let Some(secret) = clean(req.discord_client_secret) {
            cfg.discord_client_secret = Some(secret);
        }
        cfg.discord_public_key = clean(req.discord_public_key);
        cfg.allowed_guild_ids = req
            .allowed_guild_ids
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        cfg.jellyfin_internal_url = clean(req.jellyfin_internal_url);
        cfg.jellyfin_username = clean(req.jellyfin_username);
        if let Some(pw) = clean(req.jellyfin_password) {
            cfg.jellyfin_password = Some(pw);
        }

        cfg.save_atomic(&state.data_dir)
            .map_err(ApiError::internal)?;

        let new_jf = (
            cfg.jellyfin_internal_url.clone(),
            cfg.jellyfin_username.clone(),
            cfg.jellyfin_password.clone(),
        );

        let dto = AdminConfigResponse {
            discord_client_id: cfg.discord_client_id.clone(),
            has_discord_client_secret: cfg
                .discord_client_secret
                .as_deref()
                .is_some_and(|s| !s.is_empty()),
            discord_public_key: cfg.discord_public_key.clone(),
            allowed_guild_ids: cfg.allowed_guild_ids.clone(),
            jellyfin_internal_url: cfg.jellyfin_internal_url.clone(),
            jellyfin_username: cfg.jellyfin_username.clone(),
            has_jellyfin_password: cfg
                .jellyfin_password
                .as_deref()
                .is_some_and(|s| !s.is_empty()),
            configured: cfg.is_configured(),
        };
        (old_jf != new_jf, dto)
    };

    if jellyfin_changed {
        // Stop active encodings using the previous Jellyfin client before swapping it out.
        let old_client = state.jellyfin.write().await.take();
        stop_all_encodings_with_client(&state, old_client).await;
    }

    Ok(Json(resp))
}

pub async fn test_jellyfin(
    State(state): State<AppState>,
    _admin: AdminSession,
    Json(req): Json<TestJellyfinRequest>,
) -> Result<Json<TestJellyfinResponse>, ApiError> {
    let cfg = state.config.read().await;
    let url = req
        .jellyfin_internal_url
        .filter(|s| !s.trim().is_empty())
        .or_else(|| cfg.jellyfin_internal_url.clone())
        .ok_or_else(|| ApiError::bad_request("jellyfin_internal_url is required"))?;
    let username = req
        .jellyfin_username
        .filter(|s| !s.trim().is_empty())
        .or_else(|| cfg.jellyfin_username.clone())
        .ok_or_else(|| ApiError::bad_request("jellyfin_username is required"))?;
    let password = req
        .jellyfin_password
        .filter(|s| !s.trim().is_empty())
        .or_else(|| cfg.jellyfin_password.clone())
        .ok_or_else(|| ApiError::bad_request("jellyfin_password is required"))?;
    drop(cfg);

    let probe = JellyfinClient::new(url, username, password, state.http.clone());
    let jellyfin_user_id = probe.test_connection().await?;
    Ok(Json(TestJellyfinResponse {
        ok: true,
        jellyfin_user_id,
    }))
}
