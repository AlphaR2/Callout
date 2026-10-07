'use client';
// What this browser keeps for the host. There are no accounts: a room's host token is what makes this browser its host.
// Kept in localStorage: the anonymous host id, the host code once typed, and the rooms made here (with their tokens).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Play } from '@earnduel/contract';

export interface HostRoom {
  id: string;
  name: string;
  token: string;
  play: Play;
  size: number;
  createdAt: number;
}

interface HostState {
  hostId: string;
  hostCode: string | null;
  rooms: HostRoom[];
  setHostCode(code: string | null): void;
  remember(room: HostRoom): void;
  rename(id: string, name: string): void;
  forget(id: string): void;
  tokenOf(id: string): string | null;
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

export const useHost = create<HostState>()(
  persist(
    (set, get) => ({
      hostId: randomId(),
      hostCode: null,
      rooms: [],
      setHostCode: (hostCode) => set({ hostCode }),
      remember: (room) => set((s) => ({ rooms: [room, ...s.rooms.filter((r) => r.id !== room.id)].slice(0, 30) })),
      rename: (id, name) => set((s) => ({ rooms: s.rooms.map((r) => (r.id === id ? { ...r, name } : r)) })),
      forget: (id) => set((s) => ({ rooms: s.rooms.filter((r) => r.id !== id) })),
      tokenOf: (id) => get().rooms.find((r) => r.id === id)?.token ?? null,
    }),
    { name: 'earnduel.host', version: 1 },
  ),
);

/** The headers that identify this browser as a host when it creates a room. */
export const hostHeaders = () => {
  const s = useHost.getState();
  return { 'x-ed-host': s.hostId, ...(s.hostCode ? { 'x-host-code': s.hostCode } : {}) };
};
