---
title: "Discord Activity HLS playback lags on high-bitrate remuxes and MKV HE-AAC audio copies"
date: 2026-12-18
category: integration-issues
module: jellyfin
problem_type: performance_issue
component: api_layer
symptoms:
  - "High-bitrate 1080p Blu-ray movies (e.g. 15.3 Mbps 2012) stall during playback over the Discord Proxy (~8.4-9.8 Mbps measured throughput)"
  - "Jellyfin FFmpeg logs emit `Packet duration: -16` and `pts has no value` on nearly every fMP4 segment when stream-copying MKV HE-AAC audio"
  - "Jellyfin requests `AudioBitrate=3584000` (3.58 Mbps) for transcoded AAC audio from DTS-HD MA sources when no audio bitrate cap is set"
  - "Watch-party soft sync jumps `video.currentTime` into the final 1.5s of `video.buffered` right after a stall, triggering repeat stalls"
root_cause: wrong_api
resolution_type: code_fix
severity: high
tags:
  - jellyfin
  - hls
  - fmp4
  - bitrate
  - discord-proxy
  - soft-sync
  - audio
---

# Discord Activity HLS playback lags on high-bitrate remuxes and MKV HE-AAC audio copies

## Problem
Web-DL episodes (~5 Mbps) played smoothly in the Popcord Discord Activity, while certain TV episodes and high-bitrate Blu-ray movies (notably *2012* at 15.3 Mbps) stalled repeatedly despite fast Jellyfin TTFB and zero client frame drops.

## Symptoms
- **Buffer starvation on *2012***: Opening credits (`0.mp4`-`5.mp4`, 3.3-5.5 Mbps) played smoothly and buffered ~18s ahead. Once action footage began (`6.mp4`-`9.mp4`, 10.5-15.0 Mbps), each ~10.4s fMP4 segment weighed 13.0-18.6 MB and took 13.1-19.0s to download through the Discord Proxy (`8.36-9.79 Mbps` measured throughput), stalling at `92.65s` (`readyState` dropped from `4` to `2`).
- **Healthy server & decoder**: Jellyfin segment TTFB was `113-435 ms` after initial startup, and the browser decoded `1920x800` at `23.976 fps` with `0` dropped frames out of 1,245+ frames.
- **Audio timestamp errors on *Doctor X Mafia in White* (`S01E05`)**: FFmpeg remuxed at ~86x speed but logged `[mp4] Packet duration: -16 / dts: ... in stream 1 is out of range` and `pts has no value` on nearly every 6-second segment.
- **Sync stall amplification**: After `9.mp4` finished (`buffered: [0, 103.04]`), watch-party sync hard-seeked `video.currentTime` from `92.65` to `102.73`, placing the playhead 0.31s from the buffer edge.

## Root Causes
1. **Bitrate cap exceeded Discord Proxy throughput**: `build_device_profile` and `start_playback` in `src/jellyfin.rs` used a `20_000_000` (20 Mbps) `MaxStreamingBitrate` cap, letting 15.3 Mbps Blu-ray H.264 remuxes through untouched over an ~8.4-9.8 Mbps pipe.
2. **Missing audio codec/bitrate constraints + HE-AAC stream copy**:
   - Sending `"AllowAudioStreamCopy": true` with `"CopyTimestamps": true` caused Jellyfin to pass `-codec:a:0 copy -copyts -avoid_negative_ts disabled` on MKV files with a `1/1000` (1 ms) timebase and 48 kHz HE-AAC frames (`42.667 ms`), producing negative packet durations (`-16`) and missing PTS in fMP4 output.
   - Omitting `MaxAudioChannels` and an AAC `CodecProfiles` cap let Jellyfin request `AudioBitrate=3584000` when transcoding `DTS-HD MA 5.1`.
3. **Unchecked forward hard-seeks in soft sync**: `PlayerView.tsx` applied `decideSoftSyncAction` seeks unconditionally, even when the target timestamp sat inside the last 1.5s of the viewer's buffered range.

## Solution
1. **Cap default bitrate, add per-viewer quality override, and constrain AAC audio (`src/jellyfin.rs`)**:
   - Added `DEFAULT_MAX_BITRATE = 6_000_000`, `MIN_MAX_BITRATE = 1_000_000`, and `MAX_MAX_BITRATE = 20_000_000`.
   - Updated `build_device_profile(hevc_supported: bool, max_bitrate: u64)` to clamp `max_bitrate`, set `"MaxAudioChannels": "2"` on `TranscodingProfiles[0]`, and add an `Audio`/`aac` `CodecProfiles` rule enforcing `AudioBitrate <= 192000`.
   - Added optional `max_bitrate: Option<u64>` to `PlaybackStartRequest` and passed `"MaxStreamingBitrate": max_bitrate` in the `POST /Items/{item_id}/PlaybackInfo` body alongside `DeviceProfile`.
   - Set `"AllowAudioStreamCopy": false` in `start_playback` while keeping `"AllowVideoStreamCopy": true` so Jellyfin re-encodes audio cleanly via `libfdk_aac` at ~34x speed while still remuxing video.
2. **Add Quality selector and buffer-edge seek guard (`web/src/lib/api.ts`, `web/src/components/PlayerView.tsx`)**:
   - Passed optional `maxBitrate` in `startPlayback`.
   - Added `QUALITY_PRESETS` (`Auto (6 Mbps)`, `High (8 Mbps)`, `Saver (4 Mbps)`, `Source (20 Mbps)`) in the player OSD gear menu (`IconSettings`) so individual viewers can adjust their cap without restarting other viewers.
   - In `applySync`, skipped forward hard-seeks when `targetSec > video.currentTime` falls within the final `1.5s` of an already-buffered range (`end - targetSec < 1.5`).
   - Separated subtitle reset into its own `useEffect` keyed on `[playback.item_id]` so switching quality preserves the active subtitle track.
3. **Regression checks (`src/jellyfin.rs`, `tests/api_integration.rs`)**:
   - Updated `device_profile_disables_direct_play_enforces_fmp4_and_toggles_hevc` to assert `MaxStreamingBitrate == 6_000_000`, `MaxAudioChannels == "2"`, and the AAC `192000` bitrate cap.
   - Updated `playback_start_cleans_up_prior_encoding_rewrites_m3u8_and_recovers_from_401` to assert `AllowVideoStreamCopy == true`, `AllowAudioStreamCopy == false`, and `MaxStreamingBitrate == 6_000_000` on both the `PlaybackInfo` body and `DeviceProfile`.

## Verification
- Verified on *Doctor X Mafia in White* `S01E01` Jellyfin FFmpeg logs: audio switched from `copy` to `aac (libfdk_aac)` 128 kbps stereo while video stayed `copy` (~34x speed), reducing `Packet duration` warnings from nearly every segment to occasional warnings caused by `"CopyTimestamps": true`.
- `cargo test`: 11 unit tests + 4 integration tests passed.
- `cargo clippy --all-targets -- -D warnings`: passed cleanly.
- `cd web && npm run typecheck && npm run build`: passed cleanly.
- Rebuilt `popcord` via `docker compose up -d --build` and confirmed `GET /health` returned HTTP 200 (`healthy`).

## Prevention
- Diagnose HLS lag with **per-segment size / download time / TTFB** and `getVideoPlaybackQuality()` before touching transcode settings — high TTFB points to Jellyfin/storage, high dropped frames points to decoding, and slow 200 OK downloads with fast TTFB point to bitrate vs. proxy throughput.
- Keep `AllowAudioStreamCopy: false` and explicit `MaxAudioChannels` + AAC `AudioBitrate` `CodecProfiles` whenever targeting fMP4 HLS from MKV sources.
- Never let a soft-sync hard-seek target the last 1.5s of a viewer's `video.buffered` range.
- Known remaining knob if occasional `Packet duration: -16` / `-32` warnings still cause audible/visual hitches on specific MKVs: flip `"CopyTimestamps": false` in `build_device_profile` (test subtitle/seek offset carefully when doing so).

## Related Issues
- [Jellyfin PlaybackInfo ignores AudioStreamIndex without MediaSourceId](./jellyfin-playbackinfo-ignores-audio-stream-index-without-media-source-id.md)
