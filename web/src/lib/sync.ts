export interface Participant {
  user_id: string;
  username: string;
  avatar: string | null;
}

export interface RoomPlayback {
  item_id: string;
  title: string;
  media_type: string;
  series_id: string | null;
  season_id: string | null;
  next_episode_id: string | null;
  next_episode_title: string | null;
  duration_ms: number;
  playing: boolean;
  position_ms: number;
  updated_at_ms: number;
  audio_stream_index: number | null;
}

export interface RoomStateMsg {
  type: 'room_state';
  server_now_ms: number;
  playback: RoomPlayback | null;
  participants: Participant[];
}

export const IGNORE_DRIFT_MS = 500;
export const HARD_SEEK_DRIFT_MS = 2500;
export const SEEK_COOLDOWN_MS = 5000;
export const HAVE_FUTURE_DATA = 3;

export function computeTargetPositionMs(
  playback: RoomPlayback,
  serverOffsetMs: number,
  localNowMs: number,
): number {
  let target = playback.position_ms;
  if (playback.playing) {
    const estimatedServerNow = localNowMs + serverOffsetMs;
    const elapsed = Math.max(0, estimatedServerNow - playback.updated_at_ms);
    target += elapsed;
  }
  if (playback.duration_ms > 0) {
    return Math.min(target, playback.duration_ms);
  }
  return target;
}

export interface SoftSyncInput {
  currentPosMs: number;
  targetPosMs: number;
  readyState: number;
  switchingAudio: boolean;
  ended: boolean;
  lastSeekAtMs: number;
  nowMs: number;
}

export interface SoftSyncDecision {
  action: 'none' | 'rate' | 'seek';
  playbackRate: number;
  targetSec?: number;
}

export function decideSoftSyncAction(input: SoftSyncInput): SoftSyncDecision {
  if (
    input.switchingAudio ||
    input.ended ||
    input.readyState < HAVE_FUTURE_DATA ||
    input.nowMs - input.lastSeekAtMs < SEEK_COOLDOWN_MS
  ) {
    return { action: 'none', playbackRate: 1 };
  }

  const driftMs = input.targetPosMs - input.currentPosMs;
  const absDrift = Math.abs(driftMs);

  if (absDrift < IGNORE_DRIFT_MS) {
    return { action: 'none', playbackRate: 1 };
  }

  if (absDrift <= HARD_SEEK_DRIFT_MS) {
    return {
      action: 'rate',
      playbackRate: driftMs > 0 ? 1.05 : 0.95,
    };
  }

  return {
    action: 'seek',
    playbackRate: 1,
    targetSec: input.targetPosMs / 1000,
  };
}

export class RoomSocket {
  private ws: WebSocket | null = null;
  private closed = false;
  private disconnectedAt: number | null = null;
  private reconnectTimer: number | null = null;

  constructor(
    private token: string,
    private handlers: {
      onState: (msg: RoomStateMsg, serverOffsetMs: number) => void;
      onConnectionChange: (connected: boolean, droppedOverGrace: boolean) => void;
    },
  ) {}

  connect(): void {
    this.closed = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      const droppedOverGrace =
        this.disconnectedAt !== null && Date.now() - this.disconnectedAt > 8000;
      this.disconnectedAt = null;
      ws.send(JSON.stringify({ type: 'auth', token: this.token }));
      this.handlers.onConnectionChange(true, droppedOverGrace);
    };

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as RoomStateMsg;
        if (parsed.type === 'room_state') {
          const serverOffsetMs = parsed.server_now_ms - Date.now();
          this.handlers.onState(parsed, serverOffsetMs);
        }
      } catch {
        // Ignore malformed server frames.
      }
    };

    ws.onclose = () => {
      if (this.closed) return;
      if (this.disconnectedAt === null) {
        this.disconnectedAt = Date.now();
      }
      this.handlers.onConnectionChange(false, false);
      this.reconnectTimer = window.setTimeout(() => this.openSocket(), 1500);
    };
  }

  send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  close(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
