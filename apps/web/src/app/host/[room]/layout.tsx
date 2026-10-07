import { Suspense } from 'react';
import { ConsoleSkeleton, HostRoomProvider } from '@/components/host/host-room';

/** Every host page of one room shares the room (loaded once, kept fresh) and its live socket. */
export default function HostRoomLayout({ params, children }: LayoutProps<'/host/[room]'>) {
  return (
    <Suspense fallback={<ConsoleSkeleton />}>
      {params.then(({ room }) => (
        <HostRoomProvider roomId={room}>{children}</HostRoomProvider>
      ))}
    </Suspense>
  );
}
