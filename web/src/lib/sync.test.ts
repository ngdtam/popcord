import { describe, expect, it } from 'vitest';
import {
  computeTargetPositionMs,
  decideSoftSyncAction,
  HAVE_FUTURE_DATA,
  type RoomPlayback,
} from './sync';

const basePlayback: RoomPlayback = {
  item_id: 'ep1',
  title: 'Pilot',
  media_type: 'Episode',
  series_id: 's1',
  season_id: 'sn1',
  next_episode_id: 'ep2',
  next_episode_title: 'Episode 2',
  duration_ms: 120_000,
  playing: true,
  position_ms: 10_000,
  updated_at_ms: 1_000_000,
  audio_stream_index: null,
};

describe('computeTargetPositionMs', () => {
  it('projects live position using server clock offset and clamps to duration', () => {
    // Server is 500ms ahead of local clock; 4000ms after updated_at -> +4500ms.
    const pos = computeTargetPositionMs(basePlayback, 500, 1_004_000);
    expect(pos).toBe(14_500);

    // Clamps at duration_ms when elapsed exceeds episode length.
    const clamped = computeTargetPositionMs(basePlayback, 0, 1_500_000);
    expect(clamped).toBe(120_000);
  });

  it('holds position steady when paused', () => {
    const paused: RoomPlayback = { ...basePlayback, playing: false };
    expect(computeTargetPositionMs(paused, 0, 1_050_000)).toBe(10_000);
  });
});

describe('decideSoftSyncAction', () => {
  it('ignores drift under 500ms, nudges rate between 500ms and 2500ms, and seeks above 2500ms', () => {
    const common = {
      readyState: HAVE_FUTURE_DATA,
      switchingAudio: false,
      ended: false,
      lastSeekAtMs: 0,
      nowMs: 20_000,
    };

    expect(decideSoftSyncAction({ ...common, currentPosMs: 10_000, targetPosMs: 10_300 })).toEqual({
      action: 'none',
      playbackRate: 1,
    });

    expect(decideSoftSyncAction({ ...common, currentPosMs: 10_000, targetPosMs: 11_200 })).toEqual({
      action: 'rate',
      playbackRate: 1.05,
    });

    expect(decideSoftSyncAction({ ...common, currentPosMs: 11_200, targetPosMs: 10_000 })).toEqual({
      action: 'rate',
      playbackRate: 0.95,
    });

    expect(decideSoftSyncAction({ ...common, currentPosMs: 10_000, targetPosMs: 14_000 })).toEqual({
      action: 'seek',
      playbackRate: 1,
      targetSec: 14,
    });
  });

  it('suppresses sync corrections while buffering, switching audio, ended, or in 5s seek cooldown', () => {
    const base = {
      currentPosMs: 10_000,
      targetPosMs: 20_000,
      readyState: HAVE_FUTURE_DATA,
      switchingAudio: false,
      ended: false,
      lastSeekAtMs: 0,
      nowMs: 20_000,
    };

    expect(decideSoftSyncAction({ ...base, readyState: 2 }).action).toBe('none');
    expect(decideSoftSyncAction({ ...base, switchingAudio: true }).action).toBe('none');
    expect(decideSoftSyncAction({ ...base, ended: true }).action).toBe('none');
    expect(decideSoftSyncAction({ ...base, lastSeekAtMs: 17_000, nowMs: 20_000 }).action).toBe(
      'none',
    );
  });
});
