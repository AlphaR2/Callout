import { Suspense } from 'react';
import { ConsoleSkeleton, HostAccess, HostRoomProvider } from '@/components/host/host-room';

/** Every host page of one room: only for the signed-in person who hosts it; they share the room (loaded once, kept
 *  fresh) and its live socket. */
export default function HostRoomLayout({ params, children }: LayoutProps<'/host/[room]'>) {
  return (
    <Suspense fallback={<ConsoleSkeleton />}>
      {params.then(({ room }) => (
        <HostAccess roomId={room}>
          <HostRoomProvider roomId={room}>{children}</HostRoomProvider>
        </HostAccess>
      ))}
    </Suspense>
  );
}
