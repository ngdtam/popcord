import { useEffect, useState } from 'react';
import {
  fetchEpisodes,
  fetchLibraryItems,
  fetchSeasons,
  searchLibraryItems,
  type AudioTrack,
  type LibraryItem,
} from '../lib/api';
import {
  BrandMark,
  IconAlert,
  IconArrowLeft,
  IconChevronRight,
  IconClose,
  IconFilm,
  IconPlay,
  IconSearch,
  IconTv,
  IconUsers,
  IconVolume,
} from './Icons';
import type { Participant } from '../lib/sync';

interface MediaSelection {
  item_id: string;
  title: string;
  media_type: string;
  series_id: string | null;
  season_id: string | null;
  next_episode_id: string | null;
  next_episode_title: string | null;
  duration_ms: number;
  audio_stream_index: number | null;
}

interface LibraryBrowserProps {
  token: string;
  participants: Participant[];
  wsConnected: boolean;
  onSelectMedia: (selection: MediaSelection) => void;
}

function formatDurationMinutes(durationMs: number): string | null {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;
  const mins = Math.round(durationMs / 60_000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function LibraryBrowser({
  token,
  participants,
  wsConnected,
  onSelectMedia,
}: LibraryBrowserProps) {
  const [tab, setTab] = useState<'movies' | 'series'>('movies');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [selectedSeries, setSelectedSeries] = useState<LibraryItem | null>(null);
  const [seasons, setSeasons] = useState<LibraryItem[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<LibraryItem | null>(null);
  const [episodes, setEpisodes] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [heroIndex, setHeroIndex] = useState(0);
  const [showParticipants, setShowParticipants] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<{
    selection: Omit<MediaSelection, 'audio_stream_index'>;
    audioTracks: AudioTrack[];
  } | null>(null);
  const [chosenAudioIndex, setChosenAudioIndex] = useState<number | null>(null);

  useEffect(() => {
    setHeroIndex(0);
  }, [tab]);

  useEffect(() => {
    if (selectedSeries) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const run = query.trim()
      ? searchLibraryItems(token, query.trim())
      : fetchLibraryItems(token, tab);

    run
      .then((res) => {
        if (!cancelled) setItems(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load library');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, tab, query, selectedSeries, reloadTick]);

  const openSeries = async (series: LibraryItem) => {
    setSelectedSeries(series);
    setSelectedSeason(null);
    setEpisodes([]);
    setLoading(true);
    setError(null);
    try {
      const list = await fetchSeasons(token, series.id);
      setSeasons(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load seasons');
    } finally {
      setLoading(false);
    }
  };

  const openSeason = async (series: LibraryItem, season: LibraryItem) => {
    setSelectedSeason(season);
    setLoading(true);
    setError(null);
    try {
      const list = await fetchEpisodes(token, series.id, season.id);
      setEpisodes(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load episodes');
    } finally {
      setLoading(false);
    }
  };

  const startOrPromptAudio = (
    item: LibraryItem,
    selection: Omit<MediaSelection, 'audio_stream_index'>,
  ) => {
    const tracks = item.audio_tracks ?? [];
    if (tracks.length > 1) {
      const def = tracks.find((a) => a.is_default) ?? tracks[0];
      setChosenAudioIndex(def?.index ?? null);
      setPendingMedia({ selection, audioTracks: tracks });
      return;
    }
    onSelectMedia({ ...selection, audio_stream_index: tracks[0]?.index ?? null });
  };

  const handleCardClick = (item: LibraryItem) => {
    if (item.media_type === 'Series') {
      void openSeries(item);
      return;
    }
    startOrPromptAudio(item, {
      item_id: item.id,
      title: item.name,
      media_type: item.media_type,
      series_id: null,
      season_id: null,
      next_episode_id: null,
      next_episode_title: null,
      duration_ms: item.duration_ms,
    });
  };

  const handleEpisodeClick = (ep: LibraryItem, idx: number) => {
    const next = episodes[idx + 1];
    startOrPromptAudio(ep, {
      item_id: ep.id,
      title: selectedSeries ? `${selectedSeries.name} — ${ep.name}` : ep.name,
      media_type: 'Episode',
      series_id: selectedSeries?.id ?? ep.series_id,
      season_id: selectedSeason?.id ?? ep.season_id,
      next_episode_id: next?.id ?? null,
      next_episode_title: next
        ? selectedSeries
          ? `${selectedSeries.name} — ${next.name}`
          : next.name
        : null,
      duration_ms: ep.duration_ms,
    });
  };

  const trimmedQuery = query.trim();
  const heroItems = items.slice(0, 5);
  const featured = heroItems[heroIndex] ?? heroItems[0];
  const showHero = !loading && !selectedSeries && !trimmedQuery && heroItems.length > 0 && Boolean(featured);
  const sectionLabel = trimmedQuery
    ? `Search results for "${trimmedQuery}"`
    : tab === 'movies'
      ? 'Movies'
      : 'TV Shows';

  return (
    <main className="library-view">
      <header className="abyss-header">
        <div className="abyss-header-left">
          {selectedSeries ? (
            <div className="breadcrumb-bar">
              <button
                type="button"
                className="osd-btn osd-btn-glass"
                aria-label="Back"
                onClick={() => {
                  if (selectedSeason) {
                    setSelectedSeason(null);
                    setEpisodes([]);
                  } else {
                    setSelectedSeries(null);
                    setSeasons([]);
                  }
                }}
              >
                <IconArrowLeft />
              </button>
              <nav className="breadcrumb-trail" aria-label="Library navigation">
                <span className="breadcrumb-muted">TV Shows</span>
                <IconChevronRight className="breadcrumb-sep" />
                <span className={selectedSeason ? 'breadcrumb-muted' : undefined}>
                  {selectedSeries.name}
                </span>
                {selectedSeason && (
                  <>
                    <IconChevronRight className="breadcrumb-sep" />
                    <span>{selectedSeason.name}</span>
                  </>
                )}
              </nav>
            </div>
          ) : (
            <div className="abyss-brand-pill">
              <BrandMark />
              <span>Popcord</span>
            </div>
          )}
        </div>

        {!selectedSeries && (
          <div className="abyss-nav-pill" role="tablist" aria-label="Library category">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'movies' && !trimmedQuery}
              className={`abyss-nav-tab${tab === 'movies' && !trimmedQuery ? ' is-active' : ''}`}
              onClick={() => {
                setQuery('');
                setTab('movies');
              }}
            >
              <IconFilm />
              <span>Movies</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'series' && !trimmedQuery}
              className={`abyss-nav-tab${tab === 'series' && !trimmedQuery ? ' is-active' : ''}`}
              onClick={() => {
                setQuery('');
                setTab('series');
              }}
            >
              <IconTv />
              <span>TV Shows</span>
            </button>
          </div>
        )}

        <div className="abyss-header-right">
          {!selectedSeries && (
            <div className="abyss-search">
              <IconSearch className="search-icon" />
              <input
                type="search"
                className="abyss-search-input"
                aria-label="Search movies and TV shows"
                placeholder="Search..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                >
                  <IconClose />
                </button>
              )}
            </div>
          )}

          <div className="osd-menu-anchor">
            <button
              type="button"
              className={`osd-btn osd-btn-pill osd-btn-glass${showParticipants ? ' osd-btn-active' : ''}`}
              aria-label="Watch party participants"
              aria-expanded={showParticipants}
              onClick={() => setShowParticipants((v) => !v)}
            >
              <IconUsers />
              <span className="tabular">{participants.length}</span>
            </button>

            {showParticipants && (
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

      {!wsConnected && (
        <div className="abyss-status-wrap">
          <div className="osd-status-pill" role="status">
            Reconnecting to watch party...
          </div>
        </div>
      )}

      <div className="library-inner">
        {showHero && featured && (
          <section className="abyss-hero" aria-label={`Featured: ${featured.name}`}>
            {featured.poster_url && (
              <div
                className="abyss-hero-backdrop"
                style={{ backgroundImage: `url(${featured.poster_url})` }}
                aria-hidden="true"
              />
            )}
            <div className="abyss-hero-scrim" aria-hidden="true" />
            <div className="abyss-hero-content">
              <div className="abyss-hero-info">
                <h1 className="abyss-hero-title">{featured.name}</h1>
                <div className="abyss-hero-meta">
                  {featured.year && <span className="abyss-meta-pill tabular">{featured.year}</span>}
                  {formatDurationMinutes(featured.duration_ms) && (
                    <span className="abyss-meta-pill tabular">
                      {formatDurationMinutes(featured.duration_ms)}
                    </span>
                  )}
                  <span className="abyss-meta-pill">
                    {featured.media_type === 'Series' ? 'TV Show' : featured.media_type}
                  </span>
                </div>
                {featured.overview && <p className="abyss-hero-overview">{featured.overview}</p>}
                <div className="abyss-hero-actions">
                  <button
                    type="button"
                    className="btn abyss-btn-primary"
                    onClick={() => handleCardClick(featured)}
                  >
                    <IconPlay />
                    <span>{featured.media_type === 'Series' ? 'Browse Seasons' : 'Play'}</span>
                  </button>
                </div>
              </div>

              {featured.poster_url && (
                <div className="abyss-hero-poster-wrap">
                  <img
                    className="abyss-hero-poster"
                    src={featured.poster_url}
                    alt={featured.name}
                  />
                </div>
              )}
            </div>

            {heroItems.length > 1 && (
              <div className="abyss-hero-dots" role="tablist" aria-label="Featured items">
                {heroItems.map((h, i) => (
                  <button
                    key={h.id}
                    type="button"
                    role="tab"
                    aria-selected={i === heroIndex}
                    aria-label={`Spotlight ${i + 1}: ${h.name}`}
                    className={`abyss-hero-dot${i === heroIndex ? ' is-active' : ''}`}
                    onClick={() => setHeroIndex(i)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {error && (
          <div className="banner-inline banner-error" role="alert">
            <IconAlert />
            <span style={{ flex: 1 }}>{error}</span>
            <button
              type="button"
              className="btn"
              onClick={() => setReloadTick((n) => n + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {loading && !selectedSeason && (
          <div className="media-grid" aria-busy="true" aria-label="Loading library">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="abyss-skeleton-card">
                <div className="abyss-skeleton-poster" />
                <div className="abyss-skeleton-lines">
                  <div className="abyss-skeleton-line" />
                  <div className="abyss-skeleton-line abyss-skeleton-line-short" />
                </div>
              </div>
            ))}
          </div>
        )}

        {loading && selectedSeason && (
          <div className="abyss-inline-loading" aria-busy="true">
            <div className="abyss-spinner abyss-spinner-sm" aria-hidden="true" />
            <span>Loading episodes...</span>
          </div>
        )}

        {!loading && !error && !selectedSeries && items.length === 0 && (
          <div className="empty-state">
            {trimmedQuery
              ? `No movies or TV shows matched "${trimmedQuery}".`
              : 'No items found in this Jellyfin library.'}
          </div>
        )}

        {!loading && !selectedSeries && items.length > 0 && (
          <section className="abyss-section">
            <h2 className="abyss-section-title">
              <span>{sectionLabel}</span>
              <IconChevronRight />
            </h2>
            <div className="media-grid">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="abyss-card-item"
                  onClick={() => handleCardClick(item)}
                >
                  <div className="abyss-poster-frame">
                    {item.poster_url ? (
                      <img className="poster" src={item.poster_url} alt={item.name} loading="lazy" />
                    ) : (
                      <div className="poster-fallback">
                        <IconFilm />
                        <span>No poster</span>
                      </div>
                    )}
                    <div className="abyss-poster-overlay" aria-hidden="true">
                      <span className="abyss-play-circle">
                        <IconPlay />
                      </span>
                    </div>
                  </div>
                  <div className="abyss-card-meta">
                    <span className="abyss-card-title">{item.name}</span>
                    <span className="abyss-card-sub tabular">
                      {item.year ?? (item.media_type === 'Series' ? 'TV Show' : item.media_type)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {!loading && selectedSeries && !selectedSeason && (
          <section className="abyss-section">
            <h2 className="abyss-section-title">
              <span>Seasons</span>
              <IconChevronRight />
            </h2>
            <div className="media-grid">
              {seasons.map((season) => (
                <button
                  key={season.id}
                  type="button"
                  className="abyss-card-item"
                  onClick={() => void openSeason(selectedSeries, season)}
                >
                  <div className="abyss-poster-frame">
                    {season.poster_url ? (
                      <img className="poster" src={season.poster_url} alt={season.name} loading="lazy" />
                    ) : (
                      <div className="poster-fallback">
                        <IconTv />
                        <span>{season.name}</span>
                      </div>
                    )}
                    <div className="abyss-poster-overlay" aria-hidden="true">
                      <span className="abyss-play-circle">
                        <IconPlay />
                      </span>
                    </div>
                  </div>
                  <div className="abyss-card-meta">
                    <span className="abyss-card-title">{season.name}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {!loading && selectedSeries && selectedSeason && (
          <div className="episode-list">
            {episodes.map((ep, idx) => {
              const durationLabel = formatDurationMinutes(ep.duration_ms);
              return (
                <button
                  key={ep.id}
                  type="button"
                  className="episode-row"
                  onClick={() => handleEpisodeClick(ep, idx)}
                >
                  <div className="episode-main">
                    <span className="episode-num tabular">
                      {ep.index_number ? `E${String(ep.index_number).padStart(2, '0')}` : 'EP'}
                    </span>
                    <div className="episode-info">
                      <span className="media-title">{ep.name}</span>
                      {ep.overview && <span className="episode-overview">{ep.overview}</span>}
                    </div>
                  </div>
                  <div className="episode-action">
                    {durationLabel && <span className="media-sub tabular">{durationLabel}</span>}
                    <span className="episode-watch-pill">
                      <IconPlay />
                      <span>Watch</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {pendingMedia && (
          <div
            className="overlay-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Choose audio track"
          >
            <div className="overlay-card">
              <div className="brand">
                <IconVolume />
                <span>Select audio track</span>
              </div>
              <h2>{pendingMedia.selection.title}</h2>
              <p>Choose which audio stream everyone in this room will hear.</p>
              <div className="track-list" role="radiogroup" aria-label="Audio tracks">
                {pendingMedia.audioTracks.map((t) => {
                  const selected = chosenAudioIndex === t.index;
                  return (
                    <button
                      key={t.index}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="track-option"
                      onClick={() => setChosenAudioIndex(t.index)}
                    >
                      <span>{t.label}</span>
                      {t.codec && <span className="track-option-meta">{t.codec}</span>}
                    </button>
                  );
                })}
              </div>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPendingMedia(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn abyss-btn-primary"
                  onClick={() => {
                    onSelectMedia({
                      ...pendingMedia.selection,
                      audio_stream_index: chosenAudioIndex,
                    });
                    setPendingMedia(null);
                  }}
                >
                  <IconPlay />
                  <span>Watch</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
