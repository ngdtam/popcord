---
title: Jellyfin PlaybackInfo ignores AudioStreamIndex without MediaSourceId
date: 2026-12-18
category: integration-issues
module: jellyfin
problem_type: integration_issue
component: api_layer
symptoms:
  - Selecting a non-default audio track (e.g. original Chinese audio) still plays the default audio track (e.g. Vietnamese dub)
  - "POST /api/playback/start succeeds with HTTP 200 and returns a valid HLS stream, but Jellyfin ignores the requested AudioStreamIndex"
root_cause: wrong_api
resolution_type: code_fix
severity: medium
tags:
  - jellyfin
  - playback-info
  - audio-track
  - media-source-id
  - hls
---

# Jellyfin PlaybackInfo ignores AudioStreamIndex without MediaSourceId

## Problem
When starting HLS playback for a multi-audio item in Popcord, Jellyfin silently ignored the requested `AudioStreamIndex` and always streamed the file's default audio track. Even after choosing a non-default track (such as original Chinese audio over a default Vietnamese dub), playback stayed on the default track.

## Symptoms
- Selecting a non-default audio track in the pre-playback picker (`LibraryBrowser`) still played the item's default audio track.
- `POST /api/playback/start` returned HTTP 200 with a working HLS `master.m3u8` stream and no error in the UI or container logs.

## What Didn't Work
- **Sending `AudioStreamIndex` alone to `PlaybackInfo`**: `start_playback` in `src/jellyfin.rs` originally set `body["AudioStreamIndex"] = json!(idx)` on the `POST /Items/{item_id}/PlaybackInfo` request without `MediaSourceId`. Jellyfin accepted the request with HTTP 200 and returned an HLS `TranscodingUrl` using the default track.
- **Moving audio selection from mid-playback to pre-playback**: Moving track selection from `PlayerView` into `LibraryBrowser` (`startOrPromptAudio`) and storing `audio_stream_index` on `ClientMsg::SelectMedia` (`src/ws.rs`) and `RoomPlayback` (`src/state.rs`) before `loadStream` (`web/src/components/PlayerView.tsx`) calls `startPlayback` avoided mid-stream reloads, but still played the default dub because `start_playback` still omitted `MediaSourceId`.

## Solution
Send `MediaSourceId` alongside `AudioStreamIndex` in `start_playback` (`src/jellyfin.rs`) and log `requested_audio` vs. `resolved_audio` from the returned `TranscodingUrl`:

Before (`src/jellyfin.rs`, `start_playback`):
```rust
            if let Some(idx) = audio_idx {
                body["AudioStreamIndex"] = json!(idx);
            }
```

After (`src/jellyfin.rs`, `start_playback`):
```rust
            if let Some(idx) = audio_idx {
                body["AudioStreamIndex"] = json!(idx);
                body["MediaSourceId"] = json!(item_id);
            }
```

And log the resolved query parameter from `TranscodingUrl`:
```rust
    tracing::info!(
        item_id = %req.item_id,
        requested_audio = ?req.audio_stream_index,
        resolved_audio = ?extract_query_param(transcoding_url, "AudioStreamIndex"),
        "started Jellyfin playback"
    );
```

## Why This Works
Per external Jellyfin server behavior (`MediaInfoHelper.SetDeviceSpecificData`, outside this repository), `POST /Items/{item_id}/PlaybackInfo` binds `AudioStreamIndex` (and `SubtitleStreamIndex`) against a specific media source identified by `MediaSourceId`; when `MediaSourceId` is omitted, Jellyfin falls back to default stream selection for the first media source. For standard single-version items in external Jellyfin, the primary `MediaSource.Id` matches `item_id`, so passing `MediaSourceId = item_id` in `src/jellyfin.rs` (`start_playback`) makes Jellyfin select the requested `AudioStreamIndex` in `TranscodingUrl`.

**Known limitation**: For multi-version library items where `MediaSources[0]["Id"]` differs from `item_id`, `LibraryItem` (`map_item` / `extract_audio_tracks` in `src/jellyfin.rs`) and `RoomPlayback` (`src/state.rs`) would also need to carry `media_source_id` through from the item payload.

## Prevention
- Whenever calling Jellyfin's `POST /Items/{item_id}/PlaybackInfo` with stream index overrides (`AudioStreamIndex` or `SubtitleStreamIndex`), always include `MediaSourceId`.
- **Recommended check (not yet added to the test suite)**: Assert in `tests/api_integration.rs` (`playback_start_cleans_up_prior_encoding_rewrites_m3u8_and_recovers_from_401`) that the JSON body received by mock Jellyfin at `/Items/{item_id}/PlaybackInfo` contains `"MediaSourceId": "item-1"` whenever `audio_stream_index` is provided.

## Related Issues
- None in `docs/solutions/`.
