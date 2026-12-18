use std::collections::HashMap;
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Path, Query, RawQuery, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_LENGTH, CONTENT_TYPE};
use axum::http::{HeaderValue, Response, StatusCode};
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::{Mutex, RwLock};
use url::Url;

use crate::auth::{mint_media_token, verify_media_token, AuthSession};
use crate::error::ApiError;
use crate::state::{ActiveEncoding, AppState};

#[derive(Debug, Clone)]
struct CachedToken {
    access_token: String,
    jf_user_id: String,
}

pub struct JellyfinClient {
    base_url: String,
    username: String,
    password: String,
    http: reqwest::Client,
    tokens: RwLock<HashMap<String, CachedToken>>,
    refresh_lock: Mutex<()>,
}

impl JellyfinClient {
    pub fn new(base_url: String, username: String, password: String, http: reqwest::Client) -> Self {
        Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            username,
            password,
            http,
            tokens: RwLock::new(HashMap::new()),
            refresh_lock: Mutex::new(()),
        }
    }

    fn auth_header(device_id: &str, token: Option<&str>) -> String {
        match token {
            Some(tok) => format!(
                "MediaBrowser Client=\"Popcord\", Device=\"Discord Activity\", DeviceId=\"{device_id}\", Version=\"0.1.0\", Token=\"{tok}\""
            ),
            None => format!(
                "MediaBrowser Client=\"Popcord\", Device=\"Discord Activity\", DeviceId=\"{device_id}\", Version=\"0.1.0\""
            ),
        }
    }

    async fn authenticate(&self, device_id: &str) -> Result<CachedToken, ApiError> {
        let url = format!("{}/Users/AuthenticateByName", self.base_url);
        let resp = self
            .http
            .post(&url)
            .header("Authorization", Self::auth_header(device_id, None))
            .json(&json!({
                "Username": self.username,
                "Pw": self.password,
            }))
            .send()
            .await
            .map_err(|e| ApiError::bad_gateway(format!("jellyfin auth request failed: {e}")))?;

        if !resp.status().is_success() {
            return Err(ApiError::bad_gateway(format!(
                "jellyfin authentication failed ({})",
                resp.status()
            )));
        }

        let body: Value = resp
            .json()
            .await
            .map_err(|e| ApiError::bad_gateway(format!("invalid jellyfin auth response: {e}")))?;
        let access_token = body["AccessToken"]
            .as_str()
            .ok_or_else(|| ApiError::bad_gateway("missing AccessToken from Jellyfin"))?
            .to_string();
        let jf_user_id = body["User"]["Id"]
            .as_str()
            .ok_or_else(|| ApiError::bad_gateway("missing User.Id from Jellyfin"))?
            .to_string();

        let cached = CachedToken {
            access_token,
            jf_user_id,
        };
        self.tokens
            .write()
            .await
            .insert(device_id.to_string(), cached.clone());
        Ok(cached)
    }

    async fn get_token(&self, device_id: &str) -> Result<CachedToken, ApiError> {
        if let Some(tok) = self.tokens.read().await.get(device_id).cloned() {
            return Ok(tok);
        }
        let _guard = self.refresh_lock.lock().await;
        if let Some(tok) = self.tokens.read().await.get(device_id).cloned() {
            return Ok(tok);
        }
        self.authenticate(device_id).await
    }

    async fn refresh_token(&self, device_id: &str, stale_token: &str) -> Result<CachedToken, ApiError> {
        let _guard = self.refresh_lock.lock().await;
        if let Some(current) = self.tokens.read().await.get(device_id).cloned() {
            if current.access_token != stale_token {
                return Ok(current);
            }
        }
        self.authenticate(device_id).await
    }

    pub async fn test_connection(&self) -> Result<String, ApiError> {
        let tok = self.authenticate("popcord-admin-test").await?;
        Ok(tok.jf_user_id)
    }

    async fn send_authed(
        &self,
        device_id: &str,
        build: impl Fn(&reqwest::Client, &str, &CachedToken) -> reqwest::RequestBuilder,
    ) -> Result<reqwest::Response, ApiError> {
        let tok = self.get_token(device_id).await?;
        let resp = build(&self.http, &self.base_url, &tok)
            .header(
                "Authorization",
                Self::auth_header(device_id, Some(&tok.access_token)),
            )
            .send()
            .await
            .map_err(|e| ApiError::bad_gateway(format!("jellyfin request failed: {e}")))?;

        if resp.status() == reqwest::StatusCode::UNAUTHORIZED {
            let refreshed = self.refresh_token(device_id, &tok.access_token).await?;
            let retry = build(&self.http, &self.base_url, &refreshed)
                .header(
                    "Authorization",
                    Self::auth_header(device_id, Some(&refreshed.access_token)),
                )
                .send()
                .await
                .map_err(|e| ApiError::bad_gateway(format!("jellyfin retry failed: {e}")))?;
            return Ok(retry);
        }
        Ok(resp)
    }

    pub async fn stop_encoding(&self, device_id: &str, play_session_id: &str) {
        let device_owned = device_id.to_string();
        let session_owned = play_session_id.to_string();
        let result = self
            .send_authed(device_id, move |http, base, _| {
                http.delete(format!("{base}/Videos/ActiveEncodings"))
                    .query(&[
                        ("DeviceId", device_owned.as_str()),
                        ("PlaySessionId", session_owned.as_str()),
                    ])
            })
            .await;
        if let Err(err) = result {
            tracing::warn!(?err, device_id, play_session_id, "failed to stop Jellyfin encoding");
        }
    }
}

pub const DEFAULT_MAX_BITRATE: u64 = 6_000_000;
const MIN_MAX_BITRATE: u64 = 1_000_000;
const MAX_MAX_BITRATE: u64 = 20_000_000;

pub fn build_device_profile(hevc_supported: bool, max_bitrate: u64) -> Value {
    let bitrate = max_bitrate.clamp(MIN_MAX_BITRATE, MAX_MAX_BITRATE);
    let video_codec = if hevc_supported { "h264,hevc" } else { "h264" };
    json!({
        "Name": "Popcord Discord Activity",
        "MaxStreamingBitrate": bitrate,
        "DirectPlayProfiles": [],
        "TranscodingProfiles": [
            {
                "Container": "mp4",
                "Type": "Video",
                "VideoCodec": video_codec,
                "AudioCodec": "aac",
                "MaxAudioChannels": "2",
                "Protocol": "hls",
                "Context": "Streaming",
                "SegmentLength": 6,
                "MinSegments": 1,
                "BreakOnNonKeyFrames": true,
                "CopyTimestamps": true,
                "EstimateContentLength": false,
                "EnableMpegtsM2TsMode": false
            }
        ],
        "CodecProfiles": [
            {
                "Type": "Audio",
                "Codec": "aac",
                "Conditions": [
                    {
                        "Condition": "LessThanEqual",
                        "Property": "AudioBitrate",
                        "Value": "192000",
                        "IsRequired": false
                    }
                ]
            }
        ],
        "SubtitleProfiles": [
            { "Format": "srt", "Method": "External" },
            { "Format": "subrip", "Method": "External" },
            { "Format": "vtt", "Method": "External" },
            { "Format": "webvtt", "Method": "External" }
        ]
    })
}

pub fn is_allowed_media_path(path: &str) -> bool {
    let trimmed = path.trim_start_matches('/');
    if trimmed.is_empty()
        || trimmed.contains('\0')
        || trimmed.contains('\\')
        || trimmed.split('/').any(|seg| seg == ".." || seg == ".")
    {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("videos/") {
        return true;
    }
    let parts: Vec<&str> = lower.split('/').collect();
    parts.len() >= 4 && parts[0] == "items" && !parts[1].is_empty() && parts[2] == "images"
}

fn strip_api_key_from_query(raw_query: &str) -> String {
    url::form_urlencoded::parse(raw_query.as_bytes())
        .filter(|(k, _)| !k.eq_ignore_ascii_case("api_key"))
        .map(|(k, v)| {
            let mut s = url::form_urlencoded::Serializer::new(String::new());
            s.append_pair(&k, &v);
            s.finish()
        })
        .collect::<Vec<_>>()
        .join("&")
}

pub fn rewrite_jellyfin_url(uri: &str, base_dir: &str, media_token: &str) -> String {
    let (raw_path, raw_query) = match uri.split_once('?') {
        Some((p, q)) => (p, Some(q)),
        None => (uri, None),
    };

    let normalized_path = if raw_path.starts_with("http://") || raw_path.starts_with("https://") {
        Url::parse(raw_path)
            .map(|u| u.path().trim_start_matches('/').to_string())
            .unwrap_or_else(|_| raw_path.trim_start_matches('/').to_string())
    } else if raw_path.starts_with('/') {
        raw_path.trim_start_matches('/').to_string()
    } else if base_dir.is_empty() {
        raw_path.to_string()
    } else {
        format!("{}/{}", base_dir.trim_end_matches('/'), raw_path)
    };

    let clean_query = raw_query
        .map(strip_api_key_from_query)
        .filter(|q| !q.is_empty());

    match clean_query {
        Some(q) => format!("/media/{media_token}/{normalized_path}?{q}"),
        None => format!("/media/{media_token}/{normalized_path}"),
    }
}

pub fn rewrite_m3u8(playlist: &str, base_dir: &str, media_token: &str) -> String {
    let mut out = Vec::new();
    for line in playlist.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out.push(line.to_string());
        } else if trimmed.starts_with("#EXT-X-MAP:") {
            out.push(rewrite_ext_x_map_line(line, base_dir, media_token));
        } else if trimmed.starts_with('#') {
            out.push(line.to_string());
        } else {
            out.push(rewrite_jellyfin_url(trimmed, base_dir, media_token));
        }
    }
    let mut joined = out.join("\n");
    if playlist.ends_with('\n') {
        joined.push('\n');
    }
    joined
}

fn rewrite_ext_x_map_line(line: &str, base_dir: &str, media_token: &str) -> String {
    let Some(start_idx) = line.find("URI=\"") else {
        return line.to_string();
    };
    let uri_start = start_idx + 5;
    let Some(rel_end) = line[uri_start..].find('"') else {
        return line.to_string();
    };
    let uri_end = uri_start + rel_end;
    let original_uri = &line[uri_start..uri_end];
    let rewritten = rewrite_jellyfin_url(original_uri, base_dir, media_token);
    format!("{}{}{}", &line[..uri_start], rewritten, &line[uri_end..])
}

pub async fn active_jellyfin_client(state: &AppState) -> Result<Arc<JellyfinClient>, ApiError> {
    if let Some(client) = state.jellyfin.read().await.clone() {
        return Ok(client);
    }
    let cfg = state.config.read().await.clone();
    if !cfg.has_jellyfin_config() {
        return Err(ApiError::service_unavailable("Jellyfin is not configured"));
    }
    let client = Arc::new(JellyfinClient::new(
        cfg.jellyfin_internal_url.unwrap_or_default(),
        cfg.jellyfin_username.unwrap_or_default(),
        cfg.jellyfin_password.unwrap_or_default(),
        state.http.clone(),
    ));
    *state.jellyfin.write().await = Some(client.clone());
    Ok(client)
}

pub async fn stop_all_encodings_with_client(
    state: &AppState,
    client: Option<Arc<JellyfinClient>>,
) {
    let drained: Vec<ActiveEncoding> = {
        let mut map = state.active_encodings.write().await;
        map.drain().map(|(_, v)| v).collect()
    };
    let Some(client) = client else {
        return;
    };
    for enc in drained {
        client
            .stop_encoding(&enc.device_id, &enc.play_session_id)
            .await;
    }
}

pub async fn stop_viewer_encoding(state: &AppState, user_id: &str) {
    let existing = state.active_encodings.write().await.remove(user_id);
    if let Some(enc) = existing {
        if let Ok(client) = active_jellyfin_client(state).await {
            client
                .stop_encoding(&enc.device_id, &enc.play_session_id)
                .await;
        }
    }
}

#[derive(Debug, Serialize)]
pub struct LibraryItem {
    pub id: String,
    pub name: String,
    pub media_type: String,
    pub overview: Option<String>,
    pub year: Option<u32>,
    pub duration_ms: u64,
    pub poster_url: Option<String>,
    pub index_number: Option<u32>,
    pub parent_index_number: Option<u32>,
    pub series_id: Option<String>,
    pub season_id: Option<String>,
    pub audio_tracks: Vec<AudioTrack>,
}

fn stream_label(s: &Value, language: Option<&str>, index: i32) -> String {
    s["DisplayTitle"]
        .as_str()
        .or_else(|| s["Title"].as_str())
        .map(ToString::to_string)
        .unwrap_or_else(|| {
            language
                .map(ToString::to_string)
                .unwrap_or_else(|| format!("Track {index}"))
        })
}

fn extract_audio_tracks(streams: &[Value]) -> Vec<AudioTrack> {
    streams
        .iter()
        .filter_map(|s| {
            if s["Type"].as_str() != Some("Audio") {
                return None;
            }
            let index = s["Index"].as_i64().unwrap_or(-1) as i32;
            if index < 0 {
                return None;
            }
            let language = s["Language"].as_str().map(ToString::to_string);
            let codec = s["Codec"].as_str().map(ToString::to_string);
            let label = stream_label(s, language.as_deref(), index);
            Some(AudioTrack {
                index,
                label,
                language,
                codec,
                is_default: s["IsDefault"].as_bool().unwrap_or(false),
            })
        })
        .collect()
}

fn map_item(v: &Value, media_token: &str) -> Option<LibraryItem> {
    let id = v["Id"].as_str()?.to_string();
    let name = v["Name"].as_str()?.to_string();
    let media_type = v["Type"].as_str().unwrap_or("Movie").to_string();
    let ticks = v["RunTimeTicks"].as_u64().unwrap_or(0);
    let has_primary = v["ImageTags"]["Primary"].is_string();
    let poster_url = if has_primary {
        Some(format!(
            "/media/{media_token}/Items/{id}/Images/Primary?maxWidth=400&quality=85"
        ))
    } else {
        None
    };
    let audio_tracks = v["MediaStreams"]
        .as_array()
        .or_else(|| v["MediaSources"][0]["MediaStreams"].as_array())
        .map(|streams| extract_audio_tracks(streams))
        .unwrap_or_default();

    Some(LibraryItem {
        id,
        name,
        media_type,
        overview: v["Overview"].as_str().map(ToString::to_string),
        year: v["ProductionYear"].as_u64().map(|y| y as u32),
        duration_ms: ticks / 10_000,
        poster_url,
        index_number: v["IndexNumber"].as_u64().map(|n| n as u32),
        parent_index_number: v["ParentIndexNumber"].as_u64().map(|n| n as u32),
        series_id: v["SeriesId"].as_str().map(ToString::to_string),
        season_id: v["SeasonId"].as_str().map(ToString::to_string),
        audio_tracks,
    })
}

#[derive(Debug, Deserialize)]
pub struct LibraryItemsQuery {
    pub kind: Option<String>,
}

pub async fn list_library_items(
    State(state): State<AppState>,
    AuthSession(claims): AuthSession,
    Query(query): Query<LibraryItemsQuery>,
) -> Result<Json<Vec<LibraryItem>>, ApiError> {
    let client = active_jellyfin_client(&state).await?;
    let include_types = match query.kind.as_deref() {
        Some("series") | Some("tv") => "Series",
        Some("movies") | Some("movie") => "Movie",
        _ => "Movie,Series",
    };
    let include_owned = include_types.to_string();

    let resp = client
        .send_authed("popcord-browse", move |http, base, tok| {
            http.get(format!("{base}/Users/{}/Items", tok.jf_user_id))
                .query(&[
                    ("IncludeItemTypes", include_owned.as_str()),
                    ("Recursive", "true"),
                    ("Fields", "Overview,RunTimeTicks,ImageTags,MediaStreams"),
                    ("SortBy", "SortName"),
                    ("SortOrder", "Ascending"),
                    ("Limit", "100"),
                ])
        })
        .await?;
    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway("failed to fetch Jellyfin library"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid library json: {e}")))?;

    let secret = state.config.read().await.session_secret.clone();
    let media_token = mint_media_token(claims.user_id, &secret)?;

    let items = body["Items"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| map_item(v, &media_token))
                .collect()
        })
        .unwrap_or_default();
    Ok(Json(items))
}

#[derive(Debug, Deserialize)]
pub struct SearchQuery {
    pub q: String,
}

pub async fn search_library(
    State(state): State<AppState>,
    AuthSession(claims): AuthSession,
    Query(query): Query<SearchQuery>,
) -> Result<Json<Vec<LibraryItem>>, ApiError> {
    let term = query.q.trim().to_string();
    if term.is_empty() {
        return Ok(Json(Vec::new()));
    }
    let client = active_jellyfin_client(&state).await?;
    let resp = client
        .send_authed("popcord-browse", move |http, base, tok| {
            http.get(format!("{base}/Users/{}/Items", tok.jf_user_id))
                .query(&[
                    ("SearchTerm", term.as_str()),
                    ("IncludeItemTypes", "Movie,Series"),
                    ("Recursive", "true"),
                    ("Fields", "Overview,RunTimeTicks,ImageTags,MediaStreams"),
                    ("Limit", "30"),
                ])
        })
        .await?;
    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway("failed to search Jellyfin library"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid search json: {e}")))?;

    let secret = state.config.read().await.session_secret.clone();
    let media_token = mint_media_token(claims.user_id, &secret)?;
    let items = body["Items"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| map_item(v, &media_token))
                .collect()
        })
        .unwrap_or_default();
    Ok(Json(items))
}

pub async fn list_series_seasons(
    State(state): State<AppState>,
    AuthSession(claims): AuthSession,
    Path(series_id): Path<String>,
) -> Result<Json<Vec<LibraryItem>>, ApiError> {
    let client = active_jellyfin_client(&state).await?;
    let resp = client
        .send_authed("popcord-browse", move |http, base, tok| {
            http.get(format!("{base}/Shows/{series_id}/Seasons"))
                .query(&[
                    ("UserId", tok.jf_user_id.as_str()),
                    ("Fields", "Overview,ImageTags"),
                ])
        })
        .await?;
    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway("failed to fetch seasons"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid seasons json: {e}")))?;
    let secret = state.config.read().await.session_secret.clone();
    let media_token = mint_media_token(claims.user_id, &secret)?;
    let items = body["Items"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| map_item(v, &media_token))
                .collect()
        })
        .unwrap_or_default();
    Ok(Json(items))
}

#[derive(Debug, Deserialize)]
pub struct EpisodesQuery {
    pub series_id: String,
}

pub async fn list_season_episodes(
    State(state): State<AppState>,
    AuthSession(claims): AuthSession,
    Path(season_id): Path<String>,
    Query(query): Query<EpisodesQuery>,
) -> Result<Json<Vec<LibraryItem>>, ApiError> {
    let client = active_jellyfin_client(&state).await?;
    let series_id = query.series_id;
    let resp = client
        .send_authed("popcord-browse", move |http, base, tok| {
            http.get(format!("{base}/Shows/{series_id}/Episodes"))
                .query(&[
                    ("SeasonId", season_id.as_str()),
                    ("UserId", tok.jf_user_id.as_str()),
                    ("Fields", "Overview,RunTimeTicks,ImageTags,MediaStreams"),
                ])
        })
        .await?;
    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway("failed to fetch episodes"));
    }
    let body: Value = resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid episodes json: {e}")))?;
    let secret = state.config.read().await.session_secret.clone();
    let media_token = mint_media_token(claims.user_id, &secret)?;
    let items = body["Items"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| map_item(v, &media_token))
                .collect()
        })
        .unwrap_or_default();
    Ok(Json(items))
}

#[derive(Debug, Deserialize)]
pub struct PlaybackStartRequest {
    pub item_id: String,
    pub audio_stream_index: Option<i32>,
    #[serde(default)]
    pub hevc_supported: bool,
    #[serde(default)]
    pub max_bitrate: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct AudioTrack {
    pub index: i32,
    pub label: String,
    pub language: Option<String>,
    pub codec: Option<String>,
    pub is_default: bool,
}

#[derive(Debug, Serialize)]
pub struct SubtitleTrack {
    pub index: i32,
    pub label: String,
    pub language: Option<String>,
    pub codec: Option<String>,
    pub supported: bool,
    pub vtt_url: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PlaybackStartResponse {
    pub stream_url: String,
    pub play_session_id: String,
    pub duration_ms: u64,
    pub audio_tracks: Vec<AudioTrack>,
    pub subtitle_tracks: Vec<SubtitleTrack>,
}

pub async fn start_playback(
    State(state): State<AppState>,
    AuthSession(claims): AuthSession,
    Json(req): Json<PlaybackStartRequest>,
) -> Result<Json<PlaybackStartResponse>, ApiError> {
    if req.item_id.trim().is_empty() {
        return Err(ApiError::bad_request("item_id is required"));
    }

    // Serialize stream starts per viewer so rapid audio switches never race or leak FFmpeg.
    let viewer_lock = {
        let mut locks = state.viewer_playback_locks.write().await;
        locks
            .entry(claims.user_id.clone())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    };
    let _guard = viewer_lock.lock().await;

    let client = active_jellyfin_client(&state).await?;
    let device_id = format!("discord-{}", claims.user_id);

    // Stop any previous encoding for this viewer before starting a new one.
    if let Some(prev) = state.active_encodings.write().await.remove(&claims.user_id) {
        client
            .stop_encoding(&prev.device_id, &prev.play_session_id)
            .await;
    }

    let max_bitrate = req
        .max_bitrate
        .unwrap_or(DEFAULT_MAX_BITRATE)
        .clamp(MIN_MAX_BITRATE, MAX_MAX_BITRATE);
    let profile = build_device_profile(req.hevc_supported, max_bitrate);
    let item_id = req.item_id.clone();
    let audio_idx = req.audio_stream_index;

    let resp = client
        .send_authed(&device_id, move |http, base, tok| {
            let mut body = json!({
                "UserId": tok.jf_user_id,
                "DeviceProfile": profile,
                "MaxStreamingBitrate": max_bitrate,
                "AllowVideoStreamCopy": true,
                // MKV 1ms timebase yields negative durations / missing PTS when copying HE-AAC into fMP4.
                "AllowAudioStreamCopy": false,
                "EnableDirectPlay": false,
                "EnableDirectStream": true,
                "EnableTranscoding": true,
                "AutoOpenLiveStream": true,
            });
            if let Some(idx) = audio_idx {
                body["AudioStreamIndex"] = json!(idx);
                body["MediaSourceId"] = json!(item_id);
            }
            http.post(format!("{base}/Items/{item_id}/PlaybackInfo"))
                .json(&body)
        })
        .await?;

    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway(format!(
            "Jellyfin PlaybackInfo failed ({})",
            resp.status()
        )));
    }

    let info: Value = resp
        .json()
        .await
        .map_err(|e| ApiError::bad_gateway(format!("invalid PlaybackInfo json: {e}")))?;

    let media_source = info["MediaSources"]
        .as_array()
        .and_then(|arr| arr.first())
        .ok_or_else(|| ApiError::bad_gateway("no MediaSources returned by Jellyfin"))?;

    let transcoding_url = media_source["TranscodingUrl"]
        .as_str()
        .ok_or_else(|| ApiError::bad_gateway("Jellyfin did not return an HLS TranscodingUrl"))?;

    tracing::info!(
        item_id = %req.item_id,
        requested_audio = ?req.audio_stream_index,
        resolved_audio = ?extract_query_param(transcoding_url, "AudioStreamIndex"),
        "started Jellyfin playback"
    );

    let play_session_id = extract_query_param(transcoding_url, "PlaySessionId")
        .or_else(|| info["PlaySessionId"].as_str().map(ToString::to_string))
        .ok_or_else(|| ApiError::bad_gateway("missing PlaySessionId from Jellyfin"))?;

    let effective_device_id =
        extract_query_param(transcoding_url, "DeviceId").unwrap_or_else(|| device_id.clone());

    state.active_encodings.write().await.insert(
        claims.user_id.clone(),
        ActiveEncoding {
            user_id: claims.user_id.clone(),
            instance_id: claims.instance_id.clone(),
            device_id: effective_device_id,
            play_session_id: play_session_id.clone(),
        },
    );

    let secret = state.config.read().await.session_secret.clone();
    let media_token = mint_media_token(claims.user_id, &secret)?;

    let stream_url = rewrite_jellyfin_url(transcoding_url, "", &media_token);
    let media_source_id = media_source["Id"]
        .as_str()
        .unwrap_or(req.item_id.as_str());
    let duration_ms = media_source["RunTimeTicks"].as_u64().unwrap_or(0) / 10_000;

    let mut audio_tracks = Vec::new();
    let mut subtitle_tracks = Vec::new();

    if let Some(streams) = media_source["MediaStreams"].as_array() {
        audio_tracks = extract_audio_tracks(streams);
        for s in streams {
            if s["Type"].as_str() != Some("Subtitle") {
                continue;
            }
            let index = s["Index"].as_i64().unwrap_or(-1) as i32;
            if index < 0 {
                continue;
            }
            let language = s["Language"].as_str().map(ToString::to_string);
            let codec = s["Codec"].as_str().map(ToString::to_string);
            let title = stream_label(s, language.as_deref(), index);
            let codec_lower = codec.as_deref().unwrap_or("").to_ascii_lowercase();
            let is_text = matches!(
                codec_lower.as_str(),
                "srt" | "subrip" | "vtt" | "webvtt" | "text"
            );
            let (supported, label, vtt_url) = if is_text {
                (
                    true,
                    title,
                    Some(format!(
                        "/media/{media_token}/Videos/{}/{media_source_id}/Subtitles/{index}/Stream.vtt",
                        req.item_id
                    )),
                )
            } else {
                (false, format!("{title} (bitmap — unsupported)"), None)
            };
            subtitle_tracks.push(SubtitleTrack {
                index,
                label,
                language,
                codec,
                supported,
                vtt_url,
            });
        }
    }

    Ok(Json(PlaybackStartResponse {
        stream_url,
        play_session_id,
        duration_ms,
        audio_tracks,
        subtitle_tracks,
    }))
}

fn extract_query_param(url_str: &str, key: &str) -> Option<String> {
    let (_, query) = url_str.split_once('?')?;
    url::form_urlencoded::parse(query.as_bytes())
        .find(|(k, _)| k.eq_ignore_ascii_case(key))
        .map(|(_, v)| v.into_owned())
}

pub async fn proxy_media(
    State(state): State<AppState>,
    Path((media_token, upstream_path)): Path<(String, String)>,
    RawQuery(raw_query): RawQuery,
) -> Result<Response<Body>, ApiError> {
    let secret = state.config.read().await.session_secret.clone();
    let claims = verify_media_token(&media_token, &secret)?;

    if !is_allowed_media_path(&upstream_path) {
        return Err(ApiError::forbidden("upstream media path not allowed"));
    }

    let client = active_jellyfin_client(&state).await?;
    let clean_path = upstream_path.trim_start_matches('/').to_string();
    let clean_query = raw_query
        .as_deref()
        .map(strip_api_key_from_query)
        .filter(|q| !q.is_empty());

    let device_id = format!("discord-{}", claims.user_id);
    let path_for_req = clean_path.clone();
    let query_for_req = clean_query.clone();

    let upstream = client
        .send_authed(&device_id, move |http, base, _| {
            let url = match &query_for_req {
                Some(q) => format!("{base}/{path_for_req}?{q}"),
                None => format!("{base}/{path_for_req}"),
            };
            http.get(url)
        })
        .await?;

    let status = StatusCode::from_u16(upstream.status().as_u16())
        .unwrap_or(StatusCode::BAD_GATEWAY);
    let content_type = upstream
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("application/octet-stream")
        .to_string();

    let is_m3u8 = clean_path.to_ascii_lowercase().ends_with(".m3u8")
        || content_type.to_ascii_lowercase().contains("mpegurl");

    if is_m3u8 && status.is_success() {
        let text = upstream
            .text()
            .await
            .map_err(|e| ApiError::bad_gateway(format!("read playlist failed: {e}")))?;
        let base_dir = clean_path
            .rsplit_once('/')
            .map(|(dir, _)| dir)
            .unwrap_or("");
        let rewritten = rewrite_m3u8(&text, base_dir, &media_token);
        let mut resp = Response::builder()
            .status(status)
            .header(CONTENT_TYPE, "application/vnd.apple.mpegurl")
            .header(CACHE_CONTROL, "no-store")
            .body(Body::from(rewritten))
            .map_err(|e| ApiError::internal(format!("build m3u8 response: {e}")))?;
        let _ = &mut resp;
        return Ok(resp);
    }

    let mut builder = Response::builder()
        .status(status)
        .header(
            CONTENT_TYPE,
            HeaderValue::from_str(&content_type)
                .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream")),
        );
    if let Some(len) = upstream.headers().get(CONTENT_LENGTH) {
        builder = builder.header(CONTENT_LENGTH, len.clone());
    }

    // Stream segment bytes directly without buffering whole segments in RAM.
    let stream = upstream.bytes_stream();
    builder
        .body(Body::from_stream(stream))
        .map_err(|e| ApiError::internal(format!("build stream response: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn device_profile_disables_direct_play_enforces_fmp4_and_toggles_hevc() {
        let no_hevc = build_device_profile(false, DEFAULT_MAX_BITRATE);
        assert_eq!(no_hevc["MaxStreamingBitrate"], 6_000_000);
        assert_eq!(no_hevc["DirectPlayProfiles"].as_array().unwrap().len(), 0);
        assert_eq!(no_hevc["TranscodingProfiles"][0]["Container"], "mp4");
        assert_eq!(no_hevc["TranscodingProfiles"][0]["Protocol"], "hls");
        assert_eq!(no_hevc["TranscodingProfiles"][0]["CopyTimestamps"], true);
        assert_eq!(no_hevc["TranscodingProfiles"][0]["VideoCodec"], "h264");
        assert_eq!(no_hevc["TranscodingProfiles"][0]["MaxAudioChannels"], "2");
        assert_eq!(no_hevc["CodecProfiles"][0]["Codec"], "aac");
        assert_eq!(
            no_hevc["CodecProfiles"][0]["Conditions"][0]["Value"],
            "192000"
        );

        let with_hevc = build_device_profile(true, DEFAULT_MAX_BITRATE);
        assert_eq!(
            with_hevc["TranscodingProfiles"][0]["VideoCodec"],
            "h264,hevc"
        );
        let srt = with_hevc["SubtitleProfiles"]
            .as_array()
            .unwrap()
            .iter()
            .find(|p| p["Format"] == "srt")
            .unwrap();
        assert_eq!(srt["Method"], "External");
    }

    #[test]
    fn allowlist_accepts_case_insensitive_videos_and_images_and_blocks_traversal() {
        assert!(is_allowed_media_path("videos/abc/master.m3u8"));
        assert!(is_allowed_media_path("Videos/abc/Subtitles/2/Stream.vtt"));
        assert!(is_allowed_media_path("Items/abc/Images/Primary"));
        assert!(is_allowed_media_path("items/abc/images/primary"));

        assert!(!is_allowed_media_path("Users/Me"));
        assert!(!is_allowed_media_path("System/Configuration"));
        assert!(!is_allowed_media_path("videos/../Users/Me"));
        assert!(!is_allowed_media_path("videos\\..\\secret"));
    }

    #[test]
    fn m3u8_rewriter_rewrites_segments_and_ext_x_map_without_api_key() {
        let playlist = "\
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-MAP:URI=\"init.mp4?api_key=SECRET123&PlaySessionId=ps1\"
#EXTINF:6.000,
hls1/main/0.mp4?api_key=SECRET123&PlaySessionId=ps1
/videos/item1/hls1/main/1.mp4?PlaySessionId=ps1&api_key=SECRET123
";
        let rewritten = rewrite_m3u8(playlist, "videos/item1", "tok123");
        assert!(!rewritten.contains("SECRET123"));
        assert!(!rewritten.contains("api_key"));
        assert!(rewritten.contains(
            "#EXT-X-MAP:URI=\"/media/tok123/videos/item1/init.mp4?PlaySessionId=ps1\""
        ));
        assert!(rewritten
            .contains("/media/tok123/videos/item1/hls1/main/0.mp4?PlaySessionId=ps1"));
        assert!(rewritten
            .contains("/media/tok123/videos/item1/hls1/main/1.mp4?PlaySessionId=ps1"));
    }
}
