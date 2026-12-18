import { useEffect, useState } from 'react';
import {
  fetchEpisodes,
  fetchLibraryItems,
  fetchSeasons,
  searchLibraryItems,
  type AudioTrack,
  type LibraryItem,
} from '../lib/api';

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
  onSelectMedia: (selection: MediaSelection) => void;
}

export function LibraryBrowser({ token, onSelectMedia }: LibraryBrowserProps) {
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
  const [pendingMedia, setPendingMedia] = useState<{
    selection: Omit<MediaSelection, 'audio_stream_index'>;
    audioTracks: AudioTrack[];
  } | null>(null);
  const [chosenAudioIndex, setChosenAudioIndex] = useState<number | null>(null);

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

  return (
    <main className="library-view">
      <div className="library-toolbar">
        {selectedSeries ? (
          <div className="controls-group">
            <button
              type="button"
              className="btn"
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
              Back
            </button>
            <strong>
              {selectedSeries.name}
              {selectedSeason ? ` / ${selectedSeason.name}` : ''}
            </strong>
          </div>
        ) : (
          <div className="tab-group" role="tablist" aria-label="Library category">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'movies'}
              className={`btn ${tab === 'movies' && !query.trim() ? 'tab-active' : ''}`}
              onClick={() => {
                setQuery('');
                setTab('movies');
              }}
            >
              Movies
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'series'}
              className={`btn ${tab === 'series' && !query.trim() ? 'tab-active' : ''}`}
              onClick={() => {
                setQuery('');
                setTab('series');
              }}
            >
              TV Shows
            </button>
          </div>
        )}

        {!selectedSeries && (
          <input
            type="search"
            className="search-input"
            aria-label="Search movies and TV shows"
            placeholder="Search movies or shows..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>

      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn"
            onClick={() => setReloadTick((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {loading && <p className="field-hint">Loading from Jellyfin...</p>}

      {!loading && !error && !selectedSeries && items.length === 0 && (
        <p className="field-hint">
          {query.trim()
            ? `No movies or TV shows matched "${query.trim()}".`
            : 'No items found in this Jellyfin library.'}
        </p>
      )}

      {!loading && !selectedSeries && items.length > 0 && (
        <div className="media-grid">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="media-card"
              onClick={() => handleCardClick(item)}
            >
              {item.poster_url ? (
                <img className="poster" src={item.poster_url} alt={item.name} loading="lazy" />
              ) : (
                <div className="poster">No Poster</div>
              )}
              <div className="media-meta">
                <span className="media-title">{item.name}</span>
                <span className="media-sub">
                  {item.media_type}
                  {item.year ? ` · ${item.year}` : ''}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && selectedSeries && !selectedSeason && (
        <div className="media-grid">
          {seasons.map((season) => (
            <button
              key={season.id}
              type="button"
              className="media-card"
              onClick={() => void openSeason(selectedSeries, season)}
            >
              {season.poster_url ? (
                <img className="poster" src={season.poster_url} alt={season.name} loading="lazy" />
              ) : (
                <div className="poster">{season.name}</div>
              )}
              <div className="media-meta">
                <span className="media-title">{season.name}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && selectedSeries && selectedSeason && (
        <div className="episode-list">
          {episodes.map((ep, idx) => (
            <button
              key={ep.id}
              type="button"
              className="episode-row"
              onClick={() => handleEpisodeClick(ep, idx)}
            >
              <div>
                <div className="media-title">
                  {ep.index_number ? `E${ep.index_number}. ` : ''}
                  {ep.name}
                </div>
                {ep.overview && <div className="media-sub">{ep.overview.slice(0, 140)}</div>}
              </div>
              <span className="btn btn-primary">Watch</span>
            </button>
          ))}
        </div>
      )}

      {pendingMedia && (
        <div className="overlay-backdrop" role="dialog" aria-modal="true" aria-label="Choose audio track">
          <div className="overlay-card">
            <h2>{pendingMedia.selection.title}</h2>
            <p>Choose an audio track to start watching:</p>
            <select
              className="track-select"
              aria-label="Audio track"
              value={chosenAudioIndex === null ? '' : String(chosenAudioIndex)}
              onChange={(e) => setChosenAudioIndex(Number(e.target.value))}
            >
              {pendingMedia.audioTracks.map((t) => (
                <option key={t.index} value={String(t.index)}>
                  {t.label}
                </option>
              ))}
            </select>
            <div className="overlay-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onSelectMedia({
                    ...pendingMedia.selection,
                    audio_stream_index: chosenAudioIndex,
                  });
                  setPendingMedia(null);
                }}
              >
                Watch
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setPendingMedia(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
