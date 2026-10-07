'use client';
// What this browser keeps for an invitee: the seat token for each pass it has opened (so a reload keeps the seat).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface GuestState {
  seats: Record<string, string>;
  /** devices the guest last chose, so the check remembers them */
  devices: { camera: string | null; mic: string | null };
  setSeat(passToken: string, seatToken: string): void;
  setDevices(d: { camera?: string | null; mic?: string | null }): void;
}

export const useGuest = create<GuestState>()(
  persist(
    (set) => ({
      seats: {},
      devices: { camera: null, mic: null },
      setSeat: (p, s) => set((st) => ({ seats: { ...st.seats, [p]: s } })),
      setDevices: (d) => set((st) => ({ devices: { ...st.devices, ...d } })),
    }),
    { name: 'earnduel.guest', version: 1 },
  ),
);
