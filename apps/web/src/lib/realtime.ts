'use client';
// A LiveKit grant for this room: the host's token or a seated pass's token buys one, scoped to this room only.
import { useRealtimeGrantQuery } from '@/store/api';
import { statusOf } from './api';

/** Messages between the host and the seats over LiveKit data (never scores: those come from the server). */
export const HOST_TOPIC = 'ed.host';
export const SEAT_TOPIC = 'ed.seat';
export type HostMessage = { kind: 'mute'; track: 'mic' | 'camera' } | { kind: 'note'; text: string };
export type SeatMessage = { kind: 'message'; text: string };

export const encode = (m: object) => new TextEncoder().encode(JSON.stringify(m));
export function decode<T>(b: Uint8Array): T | null {
  try {
    return JSON.parse(new TextDecoder().decode(b)) as T;
  } catch {
    return null;
  }
}

/** the grant for this room, bought with a capability (null: not yet, nothing is asked). Kept for an hour. */
export function useRealtimeGrant(roomId: string, capability: string | null) {
  return useRealtimeGrantQuery({ roomId, capability: capability ?? '' }, { skip: !capability });
}
export const videoNotSetUp = (e: unknown) => statusOf(e) === 501;
