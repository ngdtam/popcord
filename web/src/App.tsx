import { useEffect, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { BrandMark, IconAlert } from './components/Icons';
import { LibraryBrowser } from './components/LibraryBrowser';
import { PlayerView } from './components/PlayerView';
import { SetupRequired } from './components/SetupRequired';
import { fetchPublicConfig } from './lib/api';
import { initDiscordActivity, signalDiscordReadyIfEmbedded, type DiscordSession } from './lib/discord';
import {
  RoomSocket,
  type Participant,
  type RoomPlayback,
} from './lib/sync';

export function App() {
  if (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/')) {
    return <AdminPanel />;
  }

  return <ActivityApp />;
}

function ActivityApp() {
  const [bootState, setBootState] = useState<'loading' | 'unconfigured' | 'ready' | 'error'>(
    'loading',
  );
  const [bootError, setBootError] = useState<string | null>(null);
  const [session, setSession] = useState<DiscordSession | null>(null);
  const [playback, setPlayback] = useState<RoomPlayback | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [wsConnected, setWsConnected] = useState(true);
  const [restartNonce, setRestartNonce] = useState(0);
  const [retryTick, setRetryTick] = useState(0);

  const socketRef = useRef<RoomSocket | null>(null);

  useEffect(() => {
    let cancelled = false;
    setBootState('loading');
    setBootError(null);

    (async () => {
      try {
        const cfg = await fetchPublicConfig();
        if (cancelled) return;
        if (!cfg.configured || !cfg.discord_client_id) {
          await signalDiscordReadyIfEmbedded();
          if (!cancelled) setBootState('unconfigured');
          return;
        }
        const discordSession = await initDiscordActivity(cfg.discord_client_id);
        if (cancelled) return;
        setSession(discordSession);
        setBootState('ready');
      } catch (err: unknown) {
        if (!cancelled) {
          setBootError(err instanceof Error ? err.message : 'Failed to initialize Discord Activity');
          setBootState('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [retryTick]);

  useEffect(() => {
    if (!session) return;
    const sock = new RoomSocket(session.auth.session_token, {
      onState: (msg, offset) => {
        setServerOffsetMs(offset);
        setPlayback(msg.playback);
        setParticipants(msg.participants);
      },
      onConnectionChange: (connected, droppedOverGrace) => {
        setWsConnected(connected);
        if (connected && droppedOverGrace) {
          setRestartNonce((n) => n + 1);
        }
      },
    });
    socketRef.current = sock;
    sock.connect();
    return () => {
      sock.close();
      socketRef.current = null;
    };
  }, [session]);

  if (bootState === 'loading') {
    return (
      <main className="app-shell activity-shell">
        <section className="abyss-splash" aria-busy="true">
          <BrandMark size="lg" />
          <div className="abyss-spinner" aria-hidden="true" />
          <p className="abyss-splash-text">Connecting to watch party...</p>
        </section>
      </main>
    );
  }

  if (bootState === 'unconfigured') {
    return <SetupRequired />;
  }

  if (bootState === 'error' || !session) {
    return (
      <main className="app-shell activity-shell">
        <section className="center-card abyss-card" role="alert">
          <div className="brand">
            <BrandMark size="lg" />
            <span>Popcord</span>
          </div>
          <h1>Could not join Popcord</h1>
          <div className="banner-inline banner-error">
            <IconAlert />
            <span>{bootError ?? 'Discord authorization was declined or failed.'}</span>
          </div>
          <div>
            <button
              type="button"
              className="btn abyss-btn-primary"
              onClick={() => setRetryTick((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell activity-shell">
      {playback ? (
        <PlayerView
          token={session.auth.session_token}
          playback={playback}
          participants={participants}
          wsConnected={wsConnected}
          serverOffsetMs={serverOffsetMs}
          restartNonce={restartNonce}
          onPlay={(position_ms) => socketRef.current?.send({ type: 'play', position_ms })}
          onPause={(position_ms) => socketRef.current?.send({ type: 'pause', position_ms })}
          onSeek={(position_ms) => socketRef.current?.send({ type: 'seek', position_ms })}
          onNextEpisode={(nextId, nextTitle) =>
            socketRef.current?.send({
              type: 'select_media',
              item_id: nextId,
              title: nextTitle,
              media_type: 'Episode',
              series_id: playback.series_id,
              season_id: playback.season_id,
              next_episode_id: null,
              next_episode_title: null,
              duration_ms: 0,
              audio_stream_index: null,
            })
          }
          onReturnToLibrary={() => socketRef.current?.send({ type: 'return_to_library' })}
        />
      ) : (
        <LibraryBrowser
          token={session.auth.session_token}
          participants={participants}
          wsConnected={wsConnected}
          onSelectMedia={(sel) => socketRef.current?.send({ type: 'select_media', ...sel })}
        />
      )}
    </div>
  );
}
