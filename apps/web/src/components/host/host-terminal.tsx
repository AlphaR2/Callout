'use client';
// A host who plays (they chose "Play · I take a seat") trades their own seat, C-01, from the console. The server gives the
// console a seat capability for that seat only (POST /v1/rooms/:id/host-seat-token), and the host gets the very desk a
// guest gets: their own account and nobody else's, the same orders, the same ranking.
import type { Room } from '@earnduel/contract';
import { useQuery } from '@tanstack/react-query';
import { TraderDesk } from '@/components/guest/desk/trader-desk';
import type { InviteView } from '@/components/guest/guest-pass';
import { Button } from '@/components/ui/button';
import { Notice, Skeleton } from '@/components/ui/misc';
import { api, bearer, data, messageOf } from '@/lib/api';

/** the room as the desk reads it (the shape a guest's invite carries) */
function asInvite(room: Room, seatToken: string): InviteView {
  const own = room.seats.find((s) => s.role === 'host');
  return {
    room: {
      id: room.id,
      name: room.name,
      play: room.play,
      size: room.size,
      hostPlays: !!room.hostPlays,
      state: room.state,
      timing: room.timing,
      place: room.place ?? null,
      drum: room.drum,
      tz: room.tz ?? null,
      doorsAt: room.doorsAt ?? null,
      bellAt: room.bellAt ?? null,
      endedAt: room.endedAt ?? null,
      round: null,
      realtime: true,
    },
    pass: {
      id: 'host',
      name: own?.name ?? 'Host',
      seat: own?.code ?? 'C-01',
      status: 'joined',
      admit: null,
      devices: null,
      left: null,
    },
    seatToken,
  };
}

export function HostTerminal({ room, token, onBack }: { room: Room; token: string; onBack: () => void }) {
  const q = useQuery({
    queryKey: ['host-seat-token', room.id],
    queryFn: () => data(api.hostSeatToken({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200),
    staleTime: 6 * 3600_000,
  });
  return (
    <div
      className="fixed inset-0 z-[var(--ed-z-sheet)] overflow-auto bg-ink-950"
      role="dialog"
      aria-label="Your terminal"
    >
      {q.data ? (
        <TraderDesk v={asInvite(room, q.data.token)} token="" host={{ onBack }} />
      ) : q.error ? (
        <div className="mx-auto flex max-w-lg flex-col gap-4 p-6">
          <Notice tone="error">{messageOf(q.error)}</Notice>
          <Button onClick={onBack}>← Console</Button>
        </div>
      ) : (
        <div className="p-6">
          <Skeleton className="h-[70vh] w-full" />
        </div>
      )}
    </div>
  );
}
