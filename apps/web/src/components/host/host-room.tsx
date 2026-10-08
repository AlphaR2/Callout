'use client';
// One room, as its host sees it: the host view over REST (polled until the live socket answers), and the live socket.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Mark, Skeleton } from '@/components/ui/misc';
import { ApiFailure, api, bearer, data } from '@/lib/api';
import { useHost } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { useLive, type LiveHandle, type LiveState } from '@/lib/live';
import { HostVideoRoom } from '@/components/video/seat-grid';
import Link from 'next/link';

interface HostRoomCtx {
  room: Room;
  token: string;
  live: LiveState;
  send: LiveHandle['send'];
  /** fetch the room again now (after an action) */
  refresh(): Promise<void>;
  /** replace the cached room with what an action returned */
  put(room: Room): void;
}
const Ctx = createContext<HostRoomCtx | null>(null);

export function useHostRoom() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useHostRoom outside HostRoomProvider');
  return c;
}

export function HostRoomProvider({ roomId, children }: { roomId: string; children: ReactNode }) {
  const hydrated = useHydrated();
  const token = useHost((s) => s.tokenOf(roomId));
  const qc = useQueryClient();
  const { live, send } = useLive(roomId, hydrated ? token : null);
  const liveOpen = live.status === 'open';
  const q = useQuery({
    queryKey: ['host-room', roomId],
    enabled: hydrated && !!token,
    queryFn: async () => (await data(api.getRoom({ params: { id: roomId }, extraHeaders: bearer(token) }), 200)).room,
    // until the live socket carries the room, keep it fresh by asking
    refetchInterval: liveOpen ? false : 3_000,
  });
  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['host-room', roomId] });
  }, [qc, roomId]);
  const put = useCallback((r: Room) => qc.setQueryData(['host-room', roomId], r), [qc, roomId]);

  if (!hydrated) return <ConsoleSkeleton />;
  if (!token) return <NotHost />;
  if (q.isError) {
    const e = q.error;
    return (
      <RoomProblem
        title={e instanceof ApiFailure && e.status === 404 ? 'This room does not exist' : 'The room did not load'}
        body={e instanceof ApiFailure ? e.message : 'Try again in a moment.'}
        retry={() => q.refetch()}
      />
    );
  }
  const room = liveOpen && live.room ? live.room : q.data;
  if (!room) return <ConsoleSkeleton />;
  /* the host's one video connection lives here, above every host page of the room */
  return (
    <Ctx.Provider value={{ room, token, live, send, refresh, put }}>
      <HostVideoRoom room={room} hostToken={token}>
        {children}
      </HostVideoRoom>
    </Ctx.Provider>
  );
}

export function ConsoleSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6"
      aria-busy
      aria-label="Loading the room"
    >
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-9 w-80" />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-28" />
          <Skeleton className="h-48" />
        </div>
        <Skeleton className="aspect-video" />
      </div>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
      <Mark size={56} />
      {children}
    </main>
  );
}

function NotHost() {
  return (
    <Centered>
      <h1 className="ed-display-l text-[32px]">This browser is not the host</h1>
      <p className="text-ink-300">
        A room is run from the browser that created it. Open it there, or start a new contest here.
      </p>
      <Button asChild variant="primary">
        <Link href="/">Start screen</Link>
      </Button>
    </Centered>
  );
}

function RoomProblem({ title, body, retry }: { title: string; body: string; retry(): void }) {
  return (
    <Centered>
      <h1 className="ed-display-l text-[32px]">{title}</h1>
      <p className="text-ink-300">{body}</p>
      <div className="flex gap-2">
        <Button onClick={retry}>Try again</Button>
        <Button asChild variant="primary">
          <Link href="/">Start screen</Link>
        </Button>
      </div>
    </Centered>
  );
}
