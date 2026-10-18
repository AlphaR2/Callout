'use client';
// One room, as its host sees it: the host view over REST (polled until the live socket answers), and the live socket.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Mark, Skeleton } from '@/components/ui/misc';
import { messageOf, statusOf } from '@/lib/api';
import { useHost } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { useLive, type LiveHandle, type LiveState } from '@/lib/live';
import { HostVideoRoom } from '@/components/video/seat-grid';
import { rest, useHostRoomQuery, useMyRoomsQuery } from '@/store/api';
import { SignedIn } from '@/components/account/shell';
import { claimDeviceRooms } from '@/lib/account';
import { useAppDispatch } from '@/store';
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

/** The console opens only for the signed-in person who hosts the room. Their account says which rooms are theirs (and
 *  gives the host token on a device that has none); a room this browser made before signing in is claimed first. */
export function HostAccess({ roomId, children }: { roomId: string; children: ReactNode }) {
  /* asked at once, not one after another: the account (SignedIn), the account's rooms (who owns this one) and, when this
     browser already holds the room's token, the room itself. The pages below read the same cache entries */
  useMyRoomsQuery(undefined, { refetchOnMountOrArgChange: true });
  const held = useHost((s) => s.tokenOf(roomId));
  useHostRoomQuery({ roomId, token: held }, { skip: !held });
  return (
    <SignedIn next={`/host/${roomId}`} ready>
      {() => <Owner roomId={roomId}>{children}</Owner>}
    </SignedIn>
  );
}

function Owner({ roomId, children }: { roomId: string; children: ReactNode }) {
  const rooms = useMyRoomsQuery();
  const remember = useHost((s) => s.remember);
  const local = useHost((s) => s.rooms.find((r) => r.id === roomId) ?? null);
  const mine = rooms.data?.find((r) => r.id === roomId && r.role === 'host' && r.hostToken);
  const [claimed, setClaimed] = useState(false);
  /* the token is kept once: a new one on every fetch of the list would reconnect the console's live socket */
  useEffect(() => {
    if (mine && !local)
      remember({
        id: mine.id,
        name: mine.name,
        token: mine.hostToken!,
        play: mine.play,
        size: mine.size,
        createdAt: mine.at,
      });
  }, [mine, local, remember]);
  /* not on the account, but this browser holds its host token: it was made here before signing in */
  useEffect(() => {
    if (rooms.data && !mine && local && !claimed)
      void claimDeviceRooms()
        .catch(() => 0)
        .then(() => rooms.refetch())
        .finally(() => setClaimed(true));
  }, [rooms, mine, local, claimed]);
  if (rooms.isError)
    return <RoomProblem title="Your rooms did not load" body={messageOf(rooms.error)} retry={() => rooms.refetch()} />;
  if (!rooms.data || (!mine && rooms.isFetching) || (!mine && local && !claimed)) return <ConsoleSkeleton />;
  if (!mine) return <NotHost />;
  return <>{children}</>;
}

export function HostRoomProvider({ roomId, children }: { roomId: string; children: ReactNode }) {
  const hydrated = useHydrated();
  const token = useHost((s) => s.tokenOf(roomId));
  const dispatch = useAppDispatch();
  const { live, send } = useLive(roomId, hydrated ? token : null);
  const liveOpen = live.status === 'open';
  // until the live socket carries the room, keep it fresh by asking
  const q = useHostRoomQuery({ roomId, token }, { skip: !hydrated || !token, pollingInterval: liveOpen ? 0 : 3_000 });
  const refresh = useCallback(async () => {
    await dispatch(rest.endpoints.hostRoom.initiate({ roomId, token }, { forceRefetch: true, subscribe: false }));
  }, [dispatch, roomId, token]);
  const put = useCallback(
    (r: Room) => void dispatch(rest.util.upsertQueryData('hostRoom', { roomId, token }, r)),
    [dispatch, roomId, token],
  );

  if (!hydrated) return <ConsoleSkeleton />;
  if (!token) return <NotHost />;
  if (q.isError) {
    const e = q.error;
    return (
      <RoomProblem
        title={statusOf(e) === 404 ? 'This room does not exist' : 'The room did not load'}
        body={statusOf(e) != null ? messageOf(e) : 'Try again in a moment.'}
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
      <h1 className="ed-display-l text-[32px]">This room is not on your account</h1>
      <p className="text-ink-300">
        A room’s console opens for the account that hosts it. Sign in with that account, or start a new contest here.
      </p>
      <Button asChild variant="primary">
        <Link href="/home">Dashboard</Link>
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
          <Link href="/home">Dashboard</Link>
        </Button>
      </div>
    </Centered>
  );
}
