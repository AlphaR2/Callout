'use client';
// A LiveKit grant for this room: the host's token or a seated pass's token buys one, scoped to this room only.
import { useQuery } from '@tanstack/react-query';
import { ApiFailure, api, bearer, data } from './api';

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

export function useRealtimeGrant(roomId: string, capability: string | null) {
  return useQuery({
    queryKey: ['realtime', roomId, capability],
    enabled: !!capability,
    queryFn: () => data(api.realtime({ params: { id: roomId }, body: {}, extraHeaders: bearer(capability) }), 200),
    staleTime: 60 * 60_000,
    retry: (n, e) => !(e instanceof ApiFailure && [403, 409, 501].includes(e.status)) && n < 2,
  });
}
export const videoNotSetUp = (e: unknown) => e instanceof ApiFailure && e.status === 501;
