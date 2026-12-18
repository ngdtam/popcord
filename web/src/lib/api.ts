export interface PublicConfig {
  configured: boolean;
  discord_client_id: string | null;
}

export interface AuthUser {
  id: string;
  username: string;
  avatar: string | null;
}

export interface TokenExchangeResult {
  access_token: string;
  session_token: string;
  media_token: string;
  user: AuthUser;
}

export interface LibraryItem {
  id: string;
  name: string;
  media_type: string;
  overview: string | null;
  year: number | null;
  duration_ms: number;
  poster_url: string | null;
  index_number: number | null;
  parent_index_number: number | null;
  series_id: string | null;
  season_id: string | null;
  audio_tracks: AudioTrack[];
}

export interface AudioTrack {
  index: number;
  label: string;
  language: string | null;
  codec: string | null;
  is_default: boolean;
}

export interface SubtitleTrack {
  index: number;
  label: string;
  language: string | null;
  codec: string | null;
  supported: boolean;
  vtt_url: string | null;
}

export interface PlaybackStartResult {
  stream_url: string;
  play_session_id: string;
  duration_ms: number;
  audio_tracks: AudioTrack[];
  subtitle_tracks: SubtitleTrack[];
}

export interface AdminStatus {
  has_password: boolean;
  using_env_password: boolean;
  authenticated: boolean;
  configured: boolean;
}

export interface AdminConfig {
  discord_client_id: string | null;
  has_discord_client_secret: boolean;
  discord_public_key: string | null;
  allowed_guild_ids: string[];
  jellyfin_internal_url: string | null;
  jellyfin_username: string | null;
  has_jellyfin_password: boolean;
  configured: boolean;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  const res = await fetch('/api/config');
  return parseJson<PublicConfig>(res);
}

export async function exchangeDiscordCode(
  code: string,
  instanceId: string,
): Promise<TokenExchangeResult> {
  const res = await fetch('/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, instance_id: instanceId }),
  });
  return parseJson<TokenExchangeResult>(res);
}

export async function fetchLibraryItems(
  token: string,
  kind: 'movies' | 'series',
): Promise<LibraryItem[]> {
  const res = await fetch(`/api/library/items?kind=${kind}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<LibraryItem[]>(res);
}

export async function searchLibraryItems(token: string, q: string): Promise<LibraryItem[]> {
  const res = await fetch(`/api/library/search?q=${encodeURIComponent(q)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<LibraryItem[]>(res);
}

export async function fetchSeasons(token: string, seriesId: string): Promise<LibraryItem[]> {
  const res = await fetch(`/api/library/series/${encodeURIComponent(seriesId)}/seasons`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<LibraryItem[]>(res);
}

export async function fetchEpisodes(
  token: string,
  seriesId: string,
  seasonId: string,
): Promise<LibraryItem[]> {
  const res = await fetch(
    `/api/library/seasons/${encodeURIComponent(seasonId)}/episodes?series_id=${encodeURIComponent(seriesId)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return parseJson<LibraryItem[]>(res);
}

export async function startPlayback(
  token: string,
  itemId: string,
  audioStreamIndex: number | undefined,
  hevcSupported: boolean,
  maxBitrate?: number,
): Promise<PlaybackStartResult> {
  const res = await fetch('/api/playback/start', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      item_id: itemId,
      audio_stream_index: audioStreamIndex,
      hevc_supported: hevcSupported,
      ...(maxBitrate !== undefined ? { max_bitrate: maxBitrate } : {}),
    }),
  });
  return parseJson<PlaybackStartResult>(res);
}

export async function fetchAdminStatus(): Promise<AdminStatus> {
  const res = await fetch('/admin/api/status', { credentials: 'same-origin' });
  return parseJson<AdminStatus>(res);
}

export async function setupAdminPassword(password: string): Promise<void> {
  const res = await fetch('/admin/api/setup-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  await parseJson(res);
}

export async function loginAdmin(password: string): Promise<void> {
  const res = await fetch('/admin/api/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  await parseJson(res);
}

export async function logoutAdmin(): Promise<void> {
  await fetch('/admin/api/logout', { method: 'POST', credentials: 'same-origin' });
}

export async function fetchAdminConfig(): Promise<AdminConfig> {
  const res = await fetch('/admin/api/config', { credentials: 'same-origin' });
  return parseJson<AdminConfig>(res);
}

export async function saveAdminConfig(payload: {
  discord_client_id: string;
  discord_client_secret: string;
  discord_public_key: string;
  allowed_guild_ids: string[];
  jellyfin_internal_url: string;
  jellyfin_username: string;
  jellyfin_password: string;
}): Promise<AdminConfig> {
  const res = await fetch('/admin/api/config', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<AdminConfig>(res);
}

export async function testJellyfinConnection(payload: {
  jellyfin_internal_url: string;
  jellyfin_username: string;
  jellyfin_password: string;
}): Promise<{ ok: boolean; jellyfin_user_id: string }> {
  const res = await fetch('/admin/api/test-jellyfin', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; jellyfin_user_id: string }>(res);
}
