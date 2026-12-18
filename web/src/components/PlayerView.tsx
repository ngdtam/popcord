import Hls from 'hls.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  startPlayback,
  type SubtitleTrack,
} from '../lib/api';
import {
  computeTargetPositionMs,
  decideSoftSyncAction,
  type RoomPlayback,
} from '../lib/sync';

interface PlayerViewProps {
  token: string;
  playback: RoomPlayback;
  serverOffsetMs: number;
  restartNonce: number;
  onPlay: (positionMs: number) => void;
  onPause: (positionMs: number) => void;
  onSeek: (positionMs: number) => void;
  onNextEpisode: (nextId: string, nextTitle: string) => void;
  onReturnToLibrary: () => void;
}

function detectHevcSupport(): boolean {
  if (typeof MediaSource === 'undefined' || typeof MediaSource.isTypeSupported !== 'function') {
    return false;
  }
  return (
    MediaSource.isTypeSupported('video/mp4; codecs="hvc1.1.6.L93.B0"') ||
    MediaSource.isTypeSupported('video/mp4; codecs="hev1.1.6.L93.B0"')
  );
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PlayerView({
  token,
  playback,
  serverOffsetMs,
  restartNonce,
  onPlay,
  onPause,
  onSeek,
  onNextEpisode,
  onReturnToLibrary,
}: PlayerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSeekAtRef = useRef<number>(0);
  const joinBtnRef = useRef<HTMLButtonElement | null>(null);
  const endPrimaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const serverOffsetMsRef = useRef(serverOffsetMs);
  serverOffsetMsRef.current = serverOffsetMs;

  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const [selectedSubIndex, setSelectedSubIndex] = useState<number | null>(null);
  const selectedSubIndexRef = useRef<number | null>(null);
  selectedSubIndexRef.current = selectedSubIndex;
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [ended, setEnded] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(playback.duration_ms / 1000);
  const [error, setError] = useState<string | null>(null);

  const selectedSubUrl =
    selectedSubIndex === null
      ? ''
      : (subtitleTracks.find((s) => s.index === selectedSubIndex)?.vtt_url ?? '');

  const setTextTracksMode = (video: HTMLVideoElement | null, mode: TextTrackMode) => {
    if (!video) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      video.textTracks[i].mode = mode;
    }
  };

  const loadStream = useCallback(async () => {
    setError(null);
    setEnded(false);

    try {
      const audioIdx = playbackRef.current.audio_stream_index ?? undefined;
      const res = await startPlayback(token, playback.item_id, audioIdx, detectHevcSupport());
      setSubtitleTracks(res.subtitle_tracks);
      if (res.duration_ms > 0) {
        setDurationSec(res.duration_ms / 1000);
      }

      const video = videoRef.current;
      if (!video) return;

      setTextTracksMode(video, 'disabled');
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      const startSec =
        computeTargetPositionMs(playbackRef.current, serverOffsetMsRef.current, Date.now()) / 1000;

      const attachAndStart = () => {
        lastSeekAtRef.current = Date.now();
        if (startSec > 0 && Number.isFinite(startSec)) {
          video.currentTime = startSec;
        }
        setTextTracksMode(video, selectedSubIndexRef.current !== null ? 'showing' : 'disabled');
        if (playbackRef.current.playing) {
          video.play().catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'NotAllowedError') {
              setAutoplayBlocked(true);
            }
          });
        } else {
          video.pause();
        }
      };

      if (Hls.isSupported()) {
        const hls = new Hls({ startPosition: startSec });
        hlsRef.current = hls;
        hls.loadSource(res.stream_url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, attachAndStart);
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            setError(`Stream error (${data.details})`);
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = res.stream_url;
        video.addEventListener('loadedmetadata', attachAndStart, { once: true });
      } else {
        setError('HLS playback is not supported in this browser.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start stream');
    }
  }, [token, playback.item_id]);

  // Start stream when media item changes or after >8s WS reconnect.
  useEffect(() => {
    setTextTracksMode(videoRef.current, 'disabled');
    setSelectedSubIndex(null);
    void loadStream();
    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [playback.item_id, restartNonce, loadStream]);

  // Keep native HTML5 TextTrack mode synced so disabling subtitles clears active cues.
  useEffect(() => {
    setTextTracksMode(videoRef.current, selectedSubUrl ? 'showing' : 'disabled');
  }, [selectedSubUrl]);

  // Apply room play/pause and gated 3-zone soft sync on an interval.
  useEffect(() => {
    const applySync = () => {
      const video = videoRef.current;
      if (!video) return;
      const now = Date.now();
      const targetMs = computeTargetPositionMs(playback, serverOffsetMs, now);

      if (playback.playing && video.paused && !ended) {
        video.play().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            setAutoplayBlocked(true);
          }
        });
      } else if (!playback.playing && !video.paused) {
        video.pause();
      }

      const decision = decideSoftSyncAction({
        currentPosMs: video.currentTime * 1000,
        targetPosMs: targetMs,
        readyState: video.readyState,
        switchingAudio: false,
        ended,
        lastSeekAtMs: lastSeekAtRef.current,
        nowMs: now,
      });

      if (video.playbackRate !== decision.playbackRate) {
        video.playbackRate = decision.playbackRate;
      }
      if (decision.action === 'seek' && decision.targetSec !== undefined) {
        lastSeekAtRef.current = now;
        video.currentTime = decision.targetSec;
      }
    };

    applySync();
    const id = window.setInterval(applySync, 1000);
    return () => window.clearInterval(id);
  }, [playback, serverOffsetMs, ended]);

  // Move focus into overlays when they open.
  useEffect(() => {
    if (autoplayBlocked) joinBtnRef.current?.focus();
  }, [autoplayBlocked]);

  useEffect(() => {
    if (ended) endPrimaryBtnRef.current?.focus();
  }, [ended]);

  // Keyboard shortcuts for custom controls.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const posMs = Math.floor((videoRef.current?.currentTime ?? 0) * 1000);
      if (e.code === 'Space') {
        e.preventDefault();
        if (playback.playing) onPause(posMs);
        else onPlay(posMs);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        onSeek(posMs + 10_000);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        onSeek(Math.max(0, posMs - 10_000));
      } else if (e.code === 'Escape' && ended) {
        setEnded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playback.playing, ended, onPlay, onPause, onSeek]);

  return (
    <main className="player-stage">
      <video
        ref={videoRef}
        className="video-el"
        playsInline
        crossOrigin="anonymous"
        onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDurationSec(e.currentTarget.duration);
          }
        }}
        onEnded={() => setEnded(true)}
      >
        {selectedSubUrl && (
          <track
            key={selectedSubIndex}
            kind="subtitles"
            src={selectedSubUrl}
            label="Subtitles"
            default
          />
        )}
      </video>

      {autoplayBlocked && (
        <div className="overlay-backdrop" role="dialog" aria-modal="true" aria-label="Join audio">
          <div className="overlay-card">
            <h2>Playback is ready</h2>
            <p>Click below to unmute and sync with the watch party.</p>
            <div className="overlay-actions">
              <button
                ref={joinBtnRef}
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const video = videoRef.current;
                  if (video) {
                    const targetSec =
                      computeTargetPositionMs(playback, serverOffsetMs, Date.now()) / 1000;
                    lastSeekAtRef.current = Date.now();
                    video.currentTime = targetSec;
                    void video.play();
                  }
                  setAutoplayBlocked(false);
                }}
              >
                Join Audio
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="overlay-backdrop" role="alertdialog" aria-label="Playback error">
          <div className="overlay-card">
            <h2>Playback interrupted</h2>
            <p>{error}</p>
            <div className="overlay-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void loadStream()}
              >
                Retry stream
              </button>
              <button type="button" className="btn" onClick={onReturnToLibrary}>
                Back to Library
              </button>
            </div>
          </div>
        </div>
      )}

      {ended && !error && (
        <div
          className="overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Playback finished"
        >
          <div className="overlay-card">
            <h2>Finished {playback.title}</h2>
            <div className="overlay-actions">
              {playback.next_episode_id && playback.next_episode_title && (
                <button
                  ref={endPrimaryBtnRef}
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    onNextEpisode(playback.next_episode_id!, playback.next_episode_title!)
                  }
                >
                  Next Episode
                </button>
              )}
              <button
                ref={playback.next_episode_id ? undefined : endPrimaryBtnRef}
                type="button"
                className="btn"
                onClick={() => {
                  setEnded(false);
                  onSeek(0);
                  onPlay(0);
                }}
              >
                Replay
              </button>
              <button type="button" className="btn" onClick={onReturnToLibrary}>
                Back to Library
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="player-controls">
        <div className="scrubber-row">
          <span className="media-sub">{formatTime(currentSec)}</span>
          <input
            type="range"
            role="slider"
            className="scrubber"
            aria-label="Seek timeline"
            aria-valuemin={0}
            aria-valuemax={Math.floor(durationSec || 0)}
            aria-valuenow={Math.floor(currentSec)}
            min={0}
            max={durationSec || 0}
            step={1}
            value={Math.min(currentSec, durationSec || 0)}
            onChange={(e) => onSeek(Math.floor(Number(e.target.value) * 1000))}
          />
          <span className="media-sub">{formatTime(durationSec)}</span>
        </div>

        <div className="controls-row">
          <div className="controls-group">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const posMs = Math.floor((videoRef.current?.currentTime ?? 0) * 1000);
                if (playback.playing) onPause(posMs);
                else onPlay(posMs);
              }}
            >
              {playback.playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="btn" onClick={onReturnToLibrary}>
              Back to Library
            </button>
            <span className="media-title">{playback.title}</span>
          </div>

          <div className="controls-group">
            <select
              className="track-select"
              aria-label="Subtitles"
              value={selectedSubIndex === null ? '' : String(selectedSubIndex)}
              onChange={(e) => {
                setTextTracksMode(videoRef.current, 'disabled');
                setSelectedSubIndex(e.target.value === '' ? null : Number(e.target.value));
              }}
            >
              <option value="">Subtitles: Off</option>
              {subtitleTracks.map((s) => (
                <option
                  key={s.index}
                  value={String(s.index)}
                  disabled={!s.supported}
                >
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </main>
  );
}
