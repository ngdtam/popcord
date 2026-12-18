import Hls from 'hls.js';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  startPlayback,
  type SubtitleTrack,
} from '../lib/api';
import {
  computeTargetPositionMs,
  decideSoftSyncAction,
  type Participant,
  type RoomPlayback,
} from '../lib/sync';
import {
  IconAlert,
  IconArrowLeft,
  IconCheck,
  IconForward,
  IconFullscreen,
  IconPause,
  IconPlay,
  IconRewind,
  IconSettings,
  IconSkipNext,
  IconSubtitles,
  IconUsers,
  IconVolume,
  IconVolumeMute,
} from './Icons';

const QUALITY_PRESETS = [
  { label: 'Auto (6 Mbps)', bitrate: 6_000_000 },
  { label: 'High (8 Mbps)', bitrate: 8_000_000 },
  { label: 'Saver (4 Mbps)', bitrate: 4_000_000 },
  { label: 'Source (20 Mbps)', bitrate: 20_000_000 },
] as const;

const DEFAULT_MAX_BITRATE = 6_000_000;

interface PlayerViewProps {
  token: string;
  playback: RoomPlayback;
  participants: Participant[];
  wsConnected: boolean;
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
  participants,
  wsConnected,
  serverOffsetMs,
  restartNonce,
  onPlay,
  onPause,
  onSeek,
  onNextEpisode,
  onReturnToLibrary,
}: PlayerViewProps) {
  const stageRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSeekAtRef = useRef<number>(0);
  const osdTimerRef = useRef<number | null>(null);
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [osdVisible, setOsdVisible] = useState(true);
  const [openMenu, setOpenMenu] = useState<'subtitles' | 'quality' | 'participants' | null>(null);
  const [maxBitrate, setMaxBitrate] = useState<number>(DEFAULT_MAX_BITRATE);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [showRemaining, setShowRemaining] = useState(true);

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
      const res = await startPlayback(
        token,
        playback.item_id,
        audioIdx,
        detectHevcSupport(),
        maxBitrate,
      );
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
  }, [token, playback.item_id, maxBitrate]);

  useEffect(() => {
    setTextTracksMode(videoRef.current, 'disabled');
    setSelectedSubIndex(null);
  }, [playback.item_id]);

  // Start stream when media item changes, quality changes, or after >8s WS reconnect.
  useEffect(() => {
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
        const targetSec = decision.targetSec;
        let nearBufferEdge = false;
        if (targetSec > video.currentTime) {
          for (let i = 0; i < video.buffered.length; i += 1) {
            const start = video.buffered.start(i);
            const end = video.buffered.end(i);
            if (targetSec >= start && targetSec <= end && end - targetSec < 1.5) {
              nearBufferEdge = true;
              break;
            }
          }
        }
        if (!nearBufferEdge) {
          lastSeekAtRef.current = now;
          video.currentTime = targetSec;
        }
      }
    };

    applySync();
    const id = window.setInterval(applySync, 1000);
    return () => window.clearInterval(id);
  }, [playback, serverOffsetMs, ended]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Move focus into overlays when they open.
  useEffect(() => {
    if (autoplayBlocked) joinBtnRef.current?.focus();
  }, [autoplayBlocked]);

  useEffect(() => {
    if (ended) endPrimaryBtnRef.current?.focus();
  }, [ended]);

  const bumpOsd = useCallback(() => {
    setOsdVisible(true);
    if (osdTimerRef.current !== null) {
      window.clearTimeout(osdTimerRef.current);
    }
    osdTimerRef.current = window.setTimeout(() => {
      setOsdVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    bumpOsd();
    return () => {
      if (osdTimerRef.current !== null) {
        window.clearTimeout(osdTimerRef.current);
      }
    };
  }, [bumpOsd, playback.playing, openMenu]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted]);

  const togglePlayPause = useCallback(() => {
    const posMs = Math.floor((videoRef.current?.currentTime ?? 0) * 1000);
    if (playback.playing) onPause(posMs);
    else onPlay(posMs);
  }, [playback.playing, onPause, onPlay]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      // Discord iframe policies may deny fullscreen; fail silently.
    }
  }, []);

  // Keyboard shortcuts for custom controls.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      bumpOsd();
      const posMs = Math.floor((videoRef.current?.currentTime ?? 0) * 1000);
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        onSeek(posMs + 10_000);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        onSeek(Math.max(0, posMs - 10_000));
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setMuted((m) => !m);
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.code === 'Escape') {
        if (openMenu !== null) {
          setOpenMenu(null);
        } else if (ended) {
          setEnded(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bumpOsd, togglePlayPause, toggleFullscreen, onSeek, openMenu, ended]);

  const progressPct =
    durationSec > 0 ? Math.min(100, Math.max(0, (currentSec / durationSec) * 100)) : 0;
  const volPct = muted ? 0 : Math.round(volume * 100);
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;
  const osdActive =
    osdVisible || !playback.playing || autoplayBlocked || ended || Boolean(error) || openMenu !== null;
  const currentPosMs = Math.floor((videoRef.current?.currentTime ?? 0) * 1000);
  const remainingSec = Math.max(0, durationSec - currentSec);

  return (
    <main
      ref={stageRef}
      className={`player-stage${osdActive ? '' : ' osd-hidden'}`}
      onMouseMove={bumpOsd}
      onPointerDown={bumpOsd}
    >
      <video
        ref={videoRef}
        className="video-el"
        playsInline
        crossOrigin="anonymous"
        onClick={() => {
          bumpOsd();
          if (openMenu !== null) {
            setOpenMenu(null);
          } else {
            togglePlayPause();
          }
        }}
        onDoubleClick={() => void toggleFullscreen()}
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

      <header className="osd-header" onFocus={bumpOsd}>
        <div className="osd-header-left">
          <button
            type="button"
            className="osd-btn osd-btn-glass"
            aria-label="Back to library"
            title="Back to library"
            onClick={onReturnToLibrary}
          >
            <IconArrowLeft />
          </button>
          <span className="osd-title" title={playback.title}>
            {playback.title}
          </span>
        </div>

        {!wsConnected && (
          <div className="osd-status-pill" role="status">
            Reconnecting to watch party...
          </div>
        )}

        <div className="osd-header-right">
          <div className="osd-menu-anchor">
            <button
              type="button"
              className={`osd-btn osd-btn-pill osd-btn-glass${
                openMenu === 'participants' ? ' osd-btn-active' : ''
              }`}
              aria-label="Watch party participants"
              aria-expanded={openMenu === 'participants'}
              onClick={() =>
                setOpenMenu((m) => (m === 'participants' ? null : 'participants'))
              }
            >
              <IconUsers />
              <span className="tabular">{participants.length}</span>
            </button>

            {openMenu === 'participants' && (
              <div
                className="osd-popover osd-popover-top"
                role="dialog"
                aria-label="Watch party participants"
              >
                <div className="osd-popover-head">Watching together ({participants.length})</div>
                <div className="osd-popover-list">
                  {participants.map((p) => (
                    <div key={p.user_id} className="osd-participant-row">
                      <span className="participant-avatar" aria-hidden="true">
                        {p.username.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="osd-participant-name">{p.username}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {autoplayBlocked && (
        <div className="overlay-backdrop" role="dialog" aria-modal="true" aria-label="Join audio">
          <div className="overlay-card">
            <div className="brand">
              <IconVolume />
              <span>Audio ready</span>
            </div>
            <h2>Playback is synced</h2>
            <p>Click below to unmute and join the watch party stream.</p>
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
                <IconVolume />
                <span>Join Audio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="overlay-backdrop" role="alertdialog" aria-label="Playback error">
          <div className="overlay-card">
            <div className="brand">
              <IconAlert />
              <span>Stream interrupted</span>
            </div>
            <h2>Playback error</h2>
            <p>{error}</p>
            <div className="overlay-actions">
              <button type="button" className="btn" onClick={onReturnToLibrary}>
                Back to Library
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void loadStream()}
              >
                Retry stream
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
            <p>Choose what to play next or return to the library.</p>
            <div className="overlay-actions">
              <button type="button" className="btn" onClick={onReturnToLibrary}>
                Back to Library
              </button>
              <button
                ref={playback.next_episode_id ? undefined : endPrimaryBtnRef}
                type="button"
                className={playback.next_episode_id ? 'btn' : 'btn btn-primary'}
                onClick={() => {
                  setEnded(false);
                  onSeek(0);
                  onPlay(0);
                }}
              >
                Replay
              </button>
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
            </div>
          </div>
        </div>
      )}

      <div className="osd-dock" onFocus={bumpOsd}>
        <div className="osd-scrubber-row">
          <span className="osd-timecode">{formatTime(currentSec)}</span>
          <input
            type="range"
            role="slider"
            className="osd-scrubber"
            style={{ '--progress': `${progressPct}%` } as CSSProperties}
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
          <button
            type="button"
            className="osd-timecode osd-timecode-btn"
            aria-label={showRemaining ? 'Show total duration' : 'Show remaining time'}
            title={showRemaining ? 'Click for total duration' : 'Click for remaining time'}
            onClick={() => setShowRemaining((r) => !r)}
          >
            {showRemaining ? `-${formatTime(remainingSec)}` : formatTime(durationSec)}
          </button>
        </div>

        <div className="osd-controls-row">
          <div className="osd-controls-group">
            <button
              type="button"
              className="osd-btn"
              aria-label="Rewind 10 seconds"
              title="Rewind 10s (←)"
              onClick={() => onSeek(Math.max(0, currentPosMs - 10_000))}
            >
              <IconRewind />
            </button>
            <button
              type="button"
              className="osd-btn osd-btn-play"
              aria-label={playback.playing ? 'Pause' : 'Play'}
              title={playback.playing ? 'Pause (Space)' : 'Play (Space)'}
              onClick={togglePlayPause}
            >
              {playback.playing ? <IconPause /> : <IconPlay />}
            </button>
            <button
              type="button"
              className="osd-btn"
              aria-label="Forward 10 seconds"
              title="Forward 10s (→)"
              onClick={() => onSeek(currentPosMs + 10_000)}
            >
              <IconForward />
            </button>
            {playback.next_episode_id && playback.next_episode_title && (
              <button
                type="button"
                className="osd-btn"
                aria-label={`Next: ${playback.next_episode_title}`}
                title={`Next: ${playback.next_episode_title}`}
                onClick={() =>
                  onNextEpisode(playback.next_episode_id!, playback.next_episode_title!)
                }
              >
                <IconSkipNext />
              </button>
            )}
          </div>

          <div className="osd-controls-group">
            <div className="osd-menu-anchor">
              <button
                type="button"
                className={`osd-btn${
                  openMenu === 'subtitles' || selectedSubIndex !== null ? ' osd-btn-active' : ''
                }`}
                aria-label="Subtitles"
                aria-expanded={openMenu === 'subtitles'}
                title="Subtitles"
                onClick={() =>
                  setOpenMenu((m) => (m === 'subtitles' ? null : 'subtitles'))
                }
              >
                <IconSubtitles />
              </button>

              {openMenu === 'subtitles' && (
                <div
                  className="osd-popover osd-popover-bottom"
                  role="menu"
                  aria-label="Subtitles"
                >
                  <div className="osd-popover-head">Subtitles</div>
                  <div className="osd-popover-list">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={selectedSubIndex === null}
                      className={`osd-menu-item${selectedSubIndex === null ? ' is-selected' : ''}`}
                      onClick={() => {
                        setTextTracksMode(videoRef.current, 'disabled');
                        setSelectedSubIndex(null);
                        setOpenMenu(null);
                      }}
                    >
                      <span>Off</span>
                      {selectedSubIndex === null && <IconCheck />}
                    </button>
                    {subtitleTracks.map((s) => {
                      const active = selectedSubIndex === s.index;
                      return (
                        <button
                          key={s.index}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          disabled={!s.supported}
                          className={`osd-menu-item${active ? ' is-selected' : ''}`}
                          onClick={() => {
                            setTextTracksMode(videoRef.current, 'disabled');
                            setSelectedSubIndex(s.index);
                            setOpenMenu(null);
                          }}
                        >
                          <span className="osd-menu-label">{s.label}</span>
                          {active && <IconCheck />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="osd-menu-anchor">
              <button
                type="button"
                className={`osd-btn${
                  openMenu === 'quality' || maxBitrate !== DEFAULT_MAX_BITRATE
                    ? ' osd-btn-active'
                    : ''
                }`}
                aria-label="Quality"
                aria-expanded={openMenu === 'quality'}
                title="Quality"
                onClick={() =>
                  setOpenMenu((m) => (m === 'quality' ? null : 'quality'))
                }
              >
                <IconSettings />
              </button>

              {openMenu === 'quality' && (
                <div
                  className="osd-popover osd-popover-bottom"
                  role="menu"
                  aria-label="Quality"
                >
                  <div className="osd-popover-head">Stream Quality</div>
                  <div className="osd-popover-list">
                    {QUALITY_PRESETS.map((preset) => {
                      const active = maxBitrate === preset.bitrate;
                      return (
                        <button
                          key={preset.bitrate}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          className={`osd-menu-item${active ? ' is-selected' : ''}`}
                          onClick={() => {
                            setMaxBitrate(preset.bitrate);
                            setOpenMenu(null);
                          }}
                        >
                          <span className="osd-menu-label">{preset.label}</span>
                          {active && <IconCheck />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="osd-volume-wrap">
              <button
                type="button"
                className="osd-btn"
                aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
                title={muted || volume === 0 ? 'Unmute (M)' : 'Mute (M)'}
                onClick={() => setMuted((m) => !m)}
              >
                {muted || volume === 0 ? <IconVolumeMute /> : <IconVolume />}
              </button>
              <input
                type="range"
                className="osd-volume-slider"
                style={{ '--vol': `${volPct}%` } as CSSProperties}
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolume(next);
                  if (next > 0 && muted) setMuted(false);
                }}
              />
            </div>

            {canFullscreen && (
              <button
                type="button"
                className="osd-btn"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                aria-pressed={isFullscreen}
                title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
                onClick={() => void toggleFullscreen()}
              >
                <IconFullscreen />
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
