use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{broadcast, Mutex, RwLock};
use tokio::task::AbortHandle;

use crate::config::RuntimeConfig;
use crate::jellyfin::JellyfinClient;

#[derive(Debug, Clone)]
pub struct ActiveEncoding {
    pub user_id: String,
    pub instance_id: String,
    pub device_id: String,
    pub play_session_id: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Participant {
    pub user_id: String,
    pub username: String,
    pub avatar: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct RoomPlayback {
    pub item_id: String,
    pub title: String,
    pub media_type: String,
    pub series_id: Option<String>,
    pub season_id: Option<String>,
    pub next_episode_id: Option<String>,
    pub next_episode_title: Option<String>,
    pub duration_ms: u64,
    pub playing: bool,
    pub position_ms: u64,
    pub updated_at_ms: u64,
    #[serde(default)]
    pub audio_stream_index: Option<i32>,
}

pub struct Room {
    pub playback: Option<RoomPlayback>,
    pub participants: HashMap<String, Participant>,
    pub tx: broadcast::Sender<String>,
}

impl Default for Room {
    fn default() -> Self {
        let (tx, _) = broadcast::channel(64);
        Self {
            playback: None,
            participants: HashMap::new(),
            tx,
        }
    }
}

#[derive(Clone)]
pub struct AppState {
    pub data_dir: PathBuf,
    pub admin_password_env: Option<String>,
    pub discord_api_base: String,
    pub disconnect_grace_duration: Duration,
    pub config: Arc<RwLock<RuntimeConfig>>,
    pub http: reqwest::Client,
    pub jellyfin: Arc<RwLock<Option<Arc<JellyfinClient>>>>,
    pub rooms: Arc<RwLock<HashMap<String, Room>>>,
    pub active_encodings: Arc<RwLock<HashMap<String, ActiveEncoding>>>,
    pub disconnect_grace: Arc<RwLock<HashMap<String, AbortHandle>>>,
    pub viewer_playback_locks: Arc<RwLock<HashMap<String, Arc<Mutex<()>>>>>,
}

impl AppState {
    pub fn new(
        data_dir: PathBuf,
        admin_password_env: Option<String>,
        config: RuntimeConfig,
    ) -> Self {
        Self {
            data_dir,
            admin_password_env,
            discord_api_base: "https://discord.com/api".to_string(),
            disconnect_grace_duration: Duration::from_secs(8),
            config: Arc::new(RwLock::new(config)),
            http: reqwest::Client::new(),
            jellyfin: Arc::new(RwLock::new(None)),
            rooms: Arc::new(RwLock::new(HashMap::new())),
            active_encodings: Arc::new(RwLock::new(HashMap::new())),
            disconnect_grace: Arc::new(RwLock::new(HashMap::new())),
            viewer_playback_locks: Arc::new(RwLock::new(HashMap::new())),
        }
    }
}
