'use client';
// What this browser keeps for the host: the rooms opened here, with their host tokens (a room's host token is what makes
// this browser its console). Rooms are made by a signed-in person, and listed on their page on any device (/me); the
// anonymous id is only for local runs where the server lets anyone host (ED_ANON_HOSTS), and for claiming the rooms made
// here before accounts.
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
  rooms: HostRoom[];
  /** the camera and mic the host chose in the console's Devices */
  devices: { camera: string | null; mic: string | null };
  setDevices(d: { camera?: string | null; mic?: string | null }): void;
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
      rooms: [],
      devices: { camera: null, mic: null },
      setDevices: (d) => set((s) => ({ devices: { ...s.devices, ...d } })),
      remember: (room) => set((s) => ({ rooms: [room, ...s.rooms.filter((r) => r.id !== room.id)].slice(0, 30) })),
      rename: (id, name) => set((s) => ({ rooms: s.rooms.map((r) => (r.id === id ? { ...r, name } : r)) })),
      forget: (id) => set((s) => ({ rooms: s.rooms.filter((r) => r.id !== id) })),
      tokenOf: (id) => get().rooms.find((r) => r.id === id)?.token ?? null,
    }),
    { name: 'earnduel.host', version: 1 },
  ),
);

/** This browser's anonymous id, for a local server that lets anyone host (a signed-in person's session decides otherwise). */
export const hostHeaders = () => ({ 'x-ed-host': useHost.getState().hostId });
