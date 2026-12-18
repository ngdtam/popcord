use std::time::Duration;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::response::IntoResponse;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};

use crate::auth::{now_ms, verify_session_token};
use crate::jellyfin::{active_jellyfin_client, stop_viewer_encoding};
use crate::state::{AppState, Participant, Room, RoomPlayback};

const PING_INTERVAL: Duration = Duration::from_secs(35);
const AUTH_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMsg {
    Auth {
        token: String,
    },
    SelectMedia {
        item_id: String,
        title: String,
        media_type: String,
        #[serde(default)]
        series_id: Option<String>,
        #[serde(default)]
        season_id: Option<String>,
        #[serde(default)]
        next_episode_id: Option<String>,
        #[serde(default)]
        next_episode_title: Option<String>,
        #[serde(default)]
        duration_ms: u64,
        #[serde(default)]
        audio_stream_index: Option<i32>,
    },
    Play {
        position_ms: u64,
    },
    Pause {
        position_ms: u64,
    },
    Seek {
        position_ms: u64,
    },
    ReturnToLibrary,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMsg {
    RoomState {
        server_now_ms: u64,
        playback: Option<Box<RoomPlayback>>,
        participants: Vec<Participant>,
    },
    Error {
        message: String,
    },
}

pub fn normalize_playback(playback: &mut RoomPlayback, now: u64) {
    if playback.playing {
        let elapsed = now.saturating_sub(playback.updated_at_ms);
        let projected = playback.position_ms.saturating_add(elapsed);
        if playback.duration_ms > 0 && projected >= playback.duration_ms {
            playback.position_ms = playback.duration_ms;
            playback.playing = false;
            playback.updated_at_ms = now;
        }
    } else if playback.duration_ms > 0 && playback.position_ms > playback.duration_ms {
        playback.position_ms = playback.duration_ms;
    }
}

fn clamp_position(position_ms: u64, duration_ms: u64) -> u64 {
    if duration_ms > 0 {
        position_ms.min(duration_ms)
    } else {
        position_ms
    }
}

fn snapshot_json(room: &mut Room) -> String {
    let now = now_ms();
    if let Some(pb) = room.playback.as_mut() {
        normalize_playback(pb, now);
    }
    let mut participants: Vec<Participant> = room.participants.values().cloned().collect();
    participants.sort_by(|a, b| a.username.cmp(&b.username));
    serde_json::to_string(&ServerMsg::RoomState {
        server_now_ms: now,
        playback: room.playback.clone().map(Box::new),
        participants,
    })
    .unwrap_or_default()
}

pub async fn ws_handler(ws: WebSocketUpgrade, State(state): State<AppState>) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: AppState) {
    let (mut sender, mut receiver) = socket.split();

    // First frame must authenticate via AuthMsg (no query-parameter tokens).
    let auth_frame = tokio::time::timeout(AUTH_TIMEOUT, receiver.next()).await;
    let claims = match auth_frame {
        Ok(Some(Ok(Message::Text(text)))) => match serde_json::from_str::<ClientMsg>(&text) {
            Ok(ClientMsg::Auth { token }) => {
                let secret = state.config.read().await.session_secret.clone();
                match verify_session_token(&token, &secret) {
                    Ok(c) => c,
                    Err(_) => {
                        let _ = sender.send(Message::Close(None)).await;
                        return;
                    }
                }
            }
            _ => {
                let _ = sender.send(Message::Close(None)).await;
                return;
            }
        },
        _ => {
            let _ = sender.send(Message::Close(None)).await;
            return;
        }
    };

    // Cancel any pending disconnect grace cleanup for this reconnecting viewer.
    if let Some(handle) = state.disconnect_grace.write().await.remove(&claims.user_id) {
        handle.abort();
    }

    let instance_id = claims.instance_id.clone();
    let user_id = claims.user_id.clone();

    let (mut rx, initial_msg) = {
        let mut rooms = state.rooms.write().await;
        let room = rooms.entry(instance_id.clone()).or_default();
        room.participants.insert(
            user_id.clone(),
            Participant {
                user_id: user_id.clone(),
                username: claims.username.clone(),
                avatar: claims.avatar.clone(),
            },
        );
        let msg = snapshot_json(room);
        let rx = room.tx.subscribe();
        let _ = room.tx.send(msg.clone());
        (rx, msg)
    };

    if sender.send(Message::Text(initial_msg.into())).await.is_err() {
        schedule_disconnect_cleanup(state, instance_id, user_id).await;
        return;
    }

    let mut ping_interval = tokio::time::interval(PING_INTERVAL);
    ping_interval.tick().await;

    loop {
        tokio::select! {
            _ = ping_interval.tick() => {
                if sender.send(Message::Ping(Default::default())).await.is_err() {
                    break;
                }
            }
            broadcast_res = rx.recv() => {
                match broadcast_res {
                    Ok(msg) => {
                        if sender.send(Message::Text(msg.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }
            incoming = receiver.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        if let Ok(cmd) = serde_json::from_str::<ClientMsg>(&text) {
                            handle_client_msg(&state, &instance_id, cmd).await;
                        }
                    }
                    Some(Ok(Message::Pong(_))) => {}
                    Some(Ok(Message::Ping(payload))) => {
                        if sender.send(Message::Pong(payload)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Close(_))) | None | Some(Err(_)) => break,
                    _ => {}
                }
            }
        }
    }

    schedule_disconnect_cleanup(state, instance_id, user_id).await;
}

async fn handle_client_msg(state: &AppState, instance_id: &str, msg: ClientMsg) {
    let mut stop_room_encodings = false;
    {
        let mut rooms = state.rooms.write().await;
        let Some(room) = rooms.get_mut(instance_id) else {
            return;
        };
        let now = now_ms();
        match msg {
            ClientMsg::Auth { .. } => return,
            ClientMsg::SelectMedia {
                item_id,
                title,
                media_type,
                series_id,
                season_id,
                next_episode_id,
                next_episode_title,
                duration_ms,
                audio_stream_index,
            } => {
                room.playback = Some(RoomPlayback {
                    item_id,
                    title,
                    media_type,
                    series_id,
                    season_id,
                    next_episode_id,
                    next_episode_title,
                    duration_ms,
                    playing: true,
                    position_ms: 0,
                    updated_at_ms: now,
                    audio_stream_index,
                });
            }
            ClientMsg::Play { position_ms } => {
                if let Some(pb) = room.playback.as_mut() {
                    pb.position_ms = clamp_position(position_ms, pb.duration_ms);
                    pb.playing = pb.duration_ms == 0 || pb.position_ms < pb.duration_ms;
                    pb.updated_at_ms = now;
                }
            }
            ClientMsg::Pause { position_ms } => {
                if let Some(pb) = room.playback.as_mut() {
                    pb.position_ms = clamp_position(position_ms, pb.duration_ms);
                    pb.playing = false;
                    pb.updated_at_ms = now;
                }
            }
            ClientMsg::Seek { position_ms } => {
                if let Some(pb) = room.playback.as_mut() {
                    pb.position_ms = clamp_position(position_ms, pb.duration_ms);
                    if pb.duration_ms > 0 && pb.position_ms >= pb.duration_ms {
                        pb.playing = false;
                    }
                    pb.updated_at_ms = now;
                }
            }
            ClientMsg::ReturnToLibrary => {
                room.playback = None;
                stop_room_encodings = true;
            }
        }
        let payload = snapshot_json(room);
        let _ = room.tx.send(payload);
    }

    if stop_room_encodings {
        stop_encodings_for_instance(state, instance_id).await;
    }
}

async fn schedule_disconnect_cleanup(state: AppState, instance_id: String, user_id: String) {
    let grace = state.disconnect_grace_duration;
    let state_clone = state.clone();
    let user_clone = user_id.clone();
    let inst_clone = instance_id.clone();

    let handle = tokio::spawn(async move {
        tokio::time::sleep(grace).await;
        state_clone.disconnect_grace.write().await.remove(&user_clone);
        stop_viewer_encoding(&state_clone, &user_clone).await;

        let mut room_emptied = false;
        {
            let mut rooms = state_clone.rooms.write().await;
            if let Some(room) = rooms.get_mut(&inst_clone) {
                room.participants.remove(&user_clone);
                if room.participants.is_empty() {
                    rooms.remove(&inst_clone);
                    room_emptied = true;
                } else {
                    let payload = snapshot_json(room);
                    let _ = room.tx.send(payload);
                }
            }
        }

        if room_emptied {
            stop_encodings_for_instance(&state_clone, &inst_clone).await;
        }
    });

    if let Some(old) = state
        .disconnect_grace
        .write()
        .await
        .insert(user_id, handle.abort_handle())
    {
        old.abort();
    }
}

async fn stop_encodings_for_instance(state: &AppState, instance_id: &str) {
    let to_stop: Vec<_> = {
        let mut map = state.active_encodings.write().await;
        let keys: Vec<String> = map
            .iter()
            .filter(|(_, enc)| enc.instance_id == instance_id)
            .map(|(k, _)| k.clone())
            .collect();
        keys.into_iter().filter_map(|k| map.remove(&k)).collect()
    };
    if to_stop.is_empty() {
        return;
    }
    if let Ok(client) = active_jellyfin_client(state).await {
        for enc in to_stop {
            client
                .stop_encoding(&enc.device_id, &enc.play_session_id)
                .await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_playback_clamps_and_pauses_at_eof() {
        let mut pb = RoomPlayback {
            item_id: "ep1".into(),
            title: "Episode 1".into(),
            media_type: "Episode".into(),
            series_id: Some("s1".into()),
            season_id: Some("sn1".into()),
            next_episode_id: Some("ep2".into()),
            next_episode_title: Some("Episode 2".into()),
            duration_ms: 100_000,
            playing: true,
            position_ms: 95_000,
            updated_at_ms: 1_000,
            audio_stream_index: None,
        };
        normalize_playback(&mut pb, 10_000);
        assert_eq!(pb.position_ms, 100_000);
        assert!(!pb.playing);
    }
}
