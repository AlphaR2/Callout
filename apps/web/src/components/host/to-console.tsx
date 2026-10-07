'use client';
// An old link to /host/[room]/go-live: Go live, the doors and the bell are in the console now.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ConsoleSkeleton, useHostRoom } from './host-room';

export function ToConsole() {
  const router = useRouter();
  const { room } = useHostRoom();
  useEffect(() => router.replace(`/host/${room.id}`), [router, room.id]);
  return <ConsoleSkeleton />;
}
