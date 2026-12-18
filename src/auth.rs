use std::time::{SystemTime, UNIX_EPOCH};

use axum::extract::{FromRequestParts, State};
use axum::http::header::{AUTHORIZATION, COOKIE};
use axum::http::request::Parts;
use axum::Json;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;

use crate::error::ApiError;
use crate::state::AppState;

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_TTL_SECS: u64 = 24 * 60 * 60;
pub const ADMIN_COOKIE_NAME: &str = "popcord_admin";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct SessionClaims {
    pub typ: String,
    pub user_id: String,
    pub username: String,
    pub avatar: Option<String>,
    pub instance_id: String,
    pub exp: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct MediaClaims {
    pub typ: String,
    pub user_id: String,
    pub exp: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct AdminClaims {
    pub typ: String,
    pub exp: u64,
}

pub fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn sign_payload<T: Serialize>(claims: &T, secret: &str) -> Result<String, ApiError> {
    let payload_json =
        serde_json::to_vec(claims).map_err(|e| ApiError::internal(format!("encode claims: {e}")))?;
    let payload_b64 = URL_SAFE_NO_PAD.encode(payload_json);
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::internal(format!("hmac init: {e}")))?;
    mac.update(payload_b64.as_bytes());
    let sig_b64 = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());
    Ok(format!("{payload_b64}.{sig_b64}"))
}

fn verify_payload<T: for<'de> Deserialize<'de>>(
    token: &str,
    secret: &str,
) -> Result<T, ApiError> {
    let (payload_b64, sig_b64) = token
        .split_once('.')
        .ok_or_else(|| ApiError::unauthorized("invalid token format"))?;
    let sig = URL_SAFE_NO_PAD
        .decode(sig_b64)
        .map_err(|_| ApiError::unauthorized("invalid token signature"))?;
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| ApiError::internal(format!("hmac init: {e}")))?;
    mac.update(payload_b64.as_bytes());
    mac.verify_slice(&sig)
        .map_err(|_| ApiError::unauthorized("invalid token signature"))?;
    let payload = URL_SAFE_NO_PAD
        .decode(payload_b64)
        .map_err(|_| ApiError::unauthorized("invalid token payload"))?;
    serde_json::from_slice::<T>(&payload)
        .map_err(|_| ApiError::unauthorized("invalid token claims"))
}

pub fn mint_session_token(
    user_id: String,
    username: String,
    avatar: Option<String>,
    instance_id: String,
    secret: &str,
) -> Result<String, ApiError> {
    let claims = SessionClaims {
        typ: "session".to_string(),
        user_id,
        username,
        avatar,
        instance_id,
        exp: now_secs() + SESSION_TTL_SECS,
    };
    sign_payload(&claims, secret)
}

pub fn verify_session_token(token: &str, secret: &str) -> Result<SessionClaims, ApiError> {
    let claims: SessionClaims = verify_payload(token, secret)?;
    if claims.typ != "session" {
        return Err(ApiError::unauthorized("wrong token type"));
    }
    if claims.exp <= now_secs() {
        return Err(ApiError::unauthorized("session expired"));
    }
    Ok(claims)
}

pub fn mint_media_token(user_id: String, secret: &str) -> Result<String, ApiError> {
    let claims = MediaClaims {
        typ: "media".to_string(),
        user_id,
        exp: now_secs() + SESSION_TTL_SECS,
    };
    sign_payload(&claims, secret)
}

pub fn verify_media_token(token: &str, secret: &str) -> Result<MediaClaims, ApiError> {
    let claims: MediaClaims = verify_payload(token, secret)?;
    if claims.typ != "media" {
        return Err(ApiError::unauthorized("wrong token type"));
    }
    if claims.exp <= now_secs() {
        return Err(ApiError::unauthorized("media token expired"));
    }
    Ok(claims)
}

pub fn mint_admin_token(admin_secret: &str) -> Result<String, ApiError> {
    let claims = AdminClaims {
        typ: "admin".to_string(),
        exp: now_secs() + SESSION_TTL_SECS,
    };
    sign_payload(&claims, admin_secret)
}

pub fn verify_admin_token(token: &str, admin_secret: &str) -> Result<AdminClaims, ApiError> {
    let claims: AdminClaims = verify_payload(token, admin_secret)?;
    if claims.typ != "admin" {
        return Err(ApiError::unauthorized("wrong token type"));
    }
    if claims.exp <= now_secs() {
        return Err(ApiError::unauthorized("admin session expired"));
    }
    Ok(claims)
}

pub struct AuthSession(pub SessionClaims);

impl FromRequestParts<AppState> for AuthSession {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| ApiError::unauthorized("missing authorization header"))?;
        let token = header
            .strip_prefix("Bearer ")
            .ok_or_else(|| ApiError::unauthorized("expected Bearer token"))?;
        let secret = state.config.read().await.session_secret.clone();
        let claims = verify_session_token(token, &secret)?;
        Ok(AuthSession(claims))
    }
}

pub struct AdminSession(pub AdminClaims);

impl FromRequestParts<AppState> for AdminSession {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let token = extract_cookie(parts, ADMIN_COOKIE_NAME).or_else(|| {
            parts
                .headers
                .get(AUTHORIZATION)
                .and_then(|v| v.to_str().ok())
                .and_then(|h| h.strip_prefix("Bearer "))
                .map(ToString::to_string)
        });
        let token = token.ok_or_else(|| ApiError::unauthorized("admin login required"))?;
        let admin_secret = state.config.read().await.admin_session_secret.clone();
        let claims = verify_admin_token(&token, &admin_secret)?;
        Ok(AdminSession(claims))
    }
}

fn extract_cookie(parts: &Parts, name: &str) -> Option<String> {
    let raw = parts.headers.get(COOKIE)?.to_str().ok()?;
    for pair in raw.split(';') {
        let (k, v) = pair.trim().split_once('=')?;
        if k == name {
            return Some(v.to_string());
        }
    }
    None
}

#[derive(Debug, Deserialize)]
pub struct TokenExchangeRequest {
    pub code: String,
    pub instance_id: String,
}

#[derive(Debug, Serialize)]
pub struct TokenExchangeUser {
    pub id: String,
    pub username: String,
    pub avatar: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct TokenExchangeResponse {
    pub access_token: String,
    pub session_token: String,
    pub media_token: String,
    pub user: TokenExchangeUser,
}

#[derive(Debug, Deserialize)]
struct DiscordTokenResponse {
    access_token: String,
}

#[derive(Debug, Deserialize)]
struct DiscordUser {
    id: String,
    username: String,
    global_name: Option<String>,
    avatar: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DiscordGuild {
    id: String,
}

pub async fn exchange_token(
    State(state): State<AppState>,
    Json(req): Json<TokenExchangeRequest>,
) -> Result<Json<TokenExchangeResponse>, ApiError> {
    if req.code.trim().is_empty() || req.instance_id.trim().is_empty() {
        return Err(ApiError::bad_request("code and instance_id are required"));
    }

    let (client_id, client_secret, allowed_guilds, session_secret) = {
        let cfg = state.config.read().await;
        if !cfg.is_configured() {
            return Err(ApiError::service_unavailable("Popcord is not configured yet"));
        }
        (
            cfg.discord_client_id.clone().unwrap_or_default(),
            cfg.discord_client_secret.clone().unwrap_or_default(),
            cfg.allowed_guild_ids.clone(),
            cfg.session_secret.clone(),
        )
    };

    let token_url = format!("{}/oauth2/token", state.discord_api_base.trim_end_matches('/'));
    let token_resp = state
        .http
        .post(&token_url)
        .form(&[
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("grant_type", "authorization_code"),
            ("code", req.code.as_str()),
        ])
        .send()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("discord token request failed: {e}")))?;

    if !token_resp.status().is_success() {
        return Err(ApiError::unauthorized("discord code exchange rejected"));
    }
    let discord_token: DiscordTokenResponse = token_resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid discord token json: {e}")))?;

    let me_url = format!("{}/users/@me", state.discord_api_base.trim_end_matches('/'));
    let me_resp = state
        .http
        .get(&me_url)
        .bearer_auth(&discord_token.access_token)
        .send()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("discord user fetch failed: {e}")))?;
    if !me_resp.status().is_success() {
        return Err(ApiError::unauthorized("discord user lookup failed"));
    }
    let discord_user: DiscordUser = me_resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid discord user json: {e}")))?;

    let guilds_url = format!(
        "{}/users/@me/guilds",
        state.discord_api_base.trim_end_matches('/')
    );
    let guilds_resp = state
        .http
        .get(&guilds_url)
        .bearer_auth(&discord_token.access_token)
        .send()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("discord guild fetch failed: {e}")))?;
    if !guilds_resp.status().is_success() {
        return Err(ApiError::forbidden("discord guild membership lookup failed"));
    }
    let guilds: Vec<DiscordGuild> = guilds_resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid discord guilds json: {e}")))?;

    let is_allowed = guilds
        .iter()
        .any(|g| allowed_guilds.iter().any(|allowed| allowed == &g.id));
    if !is_allowed {
        return Err(ApiError::forbidden(
            "your Discord server is not on Popcord's allowed server list",
        ));
    }

    let display_name = discord_user
        .global_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(discord_user.username);

    let session_token = mint_session_token(
        discord_user.id.clone(),
        display_name.clone(),
        discord_user.avatar.clone(),
        req.instance_id,
        &session_secret,
    )?;
    let media_token = mint_media_token(discord_user.id.clone(), &session_secret)?;

    Ok(Json(TokenExchangeResponse {
        access_token: discord_token.access_token,
        session_token,
        media_token,
        user: TokenExchangeUser {
            id: discord_user.id,
            username: display_name,
            avatar: discord_user.avatar,
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_media_and_admin_tokens_are_domain_separated() {
        let session_secret = "session-secret-0123456789abcdef0123456789";
        let admin_secret = "admin-secret-fedcba9876543210fedcba987654";

        let st = mint_session_token(
            "u1".into(),
            "Alice".into(),
            None,
            "inst-1".into(),
            session_secret,
        )
        .unwrap();
        let mt = mint_media_token("u1".into(), session_secret).unwrap();
        let at = mint_admin_token(admin_secret).unwrap();

        let parsed = verify_session_token(&st, session_secret).unwrap();
        assert_eq!(parsed.user_id, "u1");
        assert_eq!(parsed.instance_id, "inst-1");
        assert_eq!(verify_media_token(&mt, session_secret).unwrap().user_id, "u1");
        assert!(verify_admin_token(&at, admin_secret).is_ok());

        // Cross-scope replay must fail even with same or different secret.
        assert!(verify_media_token(&st, session_secret).is_err());
        assert!(verify_admin_token(&st, session_secret).is_err());
        assert!(verify_admin_token(&st, admin_secret).is_err());
        assert!(verify_session_token(&mt, session_secret).is_err());
        assert!(verify_admin_token(&mt, admin_secret).is_err());
        assert!(verify_session_token(&at, admin_secret).is_err());

        // Tampered payload fails.
        let tampered = format!("a{st}");
        assert!(verify_session_token(&tampered, session_secret).is_err());
    }

    #[test]
    fn expired_tokens_are_rejected() {
        let secret = "test-secret-0123456789abcdef";
        let expired_session = sign_payload(
            &SessionClaims {
                typ: "session".into(),
                user_id: "u1".into(),
                username: "Alice".into(),
                avatar: None,
                instance_id: "inst-1".into(),
                exp: now_secs().saturating_sub(10),
            },
            secret,
        )
        .unwrap();
        assert!(verify_session_token(&expired_session, secret).is_err());

        let expired_media = sign_payload(
            &MediaClaims {
                typ: "media".into(),
                user_id: "u1".into(),
                exp: now_secs().saturating_sub(10),
            },
            secret,
        )
        .unwrap();
        assert!(verify_media_token(&expired_media, secret).is_err());
    }
}
