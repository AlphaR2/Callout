'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ConsoleSkeleton, useHostRoom } from './host-room';
import { RoomForm } from './room-form';

/** Step 1 again, for a room that exists: the same form, filled in. After the bell the settings are fixed. */
export function SettingsStep() {
  const { room } = useHostRoom();
  const router = useRouter();
  const open = room.state === 'draft' || room.state === 'doors';
  useEffect(() => {
    if (!open) router.replace(`/host/${room.id}`);
  }, [open, room.id, router]);
  return open ? <RoomForm room={room} /> : <ConsoleSkeleton />;
}
