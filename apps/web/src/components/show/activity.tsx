'use client';
// What happened in the room, in words, from the room's own ledger (the server's events, never guessed).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { LedgerEvent, Room } from '@earnduel/contract';
import { api, bearer, data } from '@/lib/api';

export interface ActivityItem {
  seq: number;
  at: number;
  text: string;
  tone: 'info' | 'good' | 'warn';
}

/** The ledger, polled from the last event seen (the live socket's notices add to it when they arrive). */
export function useRoomEvents(roomId: string, token: string | null, every = 3000) {
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const after = useRef(0);
  const q = useQuery({
    queryKey: ['events', roomId, !!token],
    queryFn: async () =>
      (
        await data(
          api.roomEvents({ params: { id: roomId }, query: { after: after.current }, extraHeaders: bearer(token) }),
          200,
        )
      ).events,
    refetchInterval: every,
  });
  useEffect(() => {
    const fresh = q.data?.filter((e) => e.seq > after.current) ?? [];
    if (!fresh.length) return;
    after.current = fresh[fresh.length - 1]!.seq;
    setEvents((old) => [...old, ...fresh].slice(-300));
  }, [q.data]);
  return events;
}

const nameOf = (room: Room, data: Record<string, unknown>) => {
  const pass = typeof data.pass === 'string' ? room.passes.find((p) => p.id === data.pass) : undefined;
  if (pass) return pass.name;
  const seat = typeof data.seat === 'string' ? room.seats.find((s) => s.code === data.seat) : undefined;
  return seat?.name ?? (typeof data.seat === 'string' ? data.seat : 'Someone');
};

/** One ledger event as a sentence for the host, or null for the ones that are not news. */
export function describe(e: LedgerEvent, room: Room): ActivityItem | null {
  const d = e.data as Record<string, unknown>;
  const who = () => nameOf(room, d);
  const t = (text: string, tone: ActivityItem['tone'] = 'info'): ActivityItem => ({ seq: e.seq, at: e.at, text, tone });
  switch (e.type) {
    case 'room.created':
      return t('The room was created');
    case 'pass.sent':
      return t(`Pass sent to ${String(d.name ?? who())}`);
    case 'pass.mailed':
      return d.status === 'sent'
        ? t(`${who()}’s pass was emailed`)
        : d.status === 'failed'
          ? t(`${who()}’s pass email failed`, 'warn')
          : null;
    case 'pass.opened':
      return t(`${who()} opened their pass`);
    case 'pass.joined':
      return t(`${who()} took their seat`);
    case 'pass.ready':
      return t(`${who()} is ready at the door`, 'good');
    case 'seat.ready':
      return d.again ? t(`${who()} is ready again`, 'good') : null;
    case 'pass.admitted':
      return t(`${who()} was let in`, 'good');
    case 'pass.sentback':
      return t(`${who()} was sent back`, 'warn');
    case 'pass.revoked':
      return t(`${who()}’s pass was cancelled`, 'warn');
    case 'seat.left':
      return t(d.live ? `${who()} left the show` : `${who()} left the room`, 'warn');
    case 'room.doors':
      return t('You went live: the doors opened', 'good');
    case 'room.bell':
      return t(`The bell: the show started with ${Number(d.seated ?? 0)} in`, 'good');
    case 'room.break':
      return t('Break');
    case 'round.end':
      return t('The round ended');
    case 'seat.out':
      return t(`${who()} is out`, 'warn');
    case 'seat.through':
      return t(`${who()} goes through`, 'good');
    case 'room.ended':
      return t('The show ended');
    case 'room.closed':
      return t('The room was closed');
    case 'venue.fill':
      return t(`${who()} · fill ${String(d.side ?? '')} ${String(d.market ?? '')}`.trim());
    default:
      return null;
  }
}

export function ActivityFeed({ items, className }: { items: ActivityItem[]; className?: string }) {
  if (!items.length) return <p className="py-4 text-[14px] text-ink-500">Nothing yet.</p>;
  return (
    <ol className={className} aria-live="polite" aria-relevant="additions">
      {[...items].reverse().map((i) => (
        <li key={i.seq} className="flex gap-3 border-t border-ink-700 py-2 first:border-t-0">
          <time
            className="w-12 shrink-0 font-mono text-[12px] text-ink-500 tabular-nums"
            dateTime={new Date(i.at).toISOString()}
          >
            {new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(i.at)}
          </time>
          <span className={i.tone === 'good' ? 'text-paper' : i.tone === 'warn' ? 'text-amber' : 'text-ink-300'}>
            {i.text}
          </span>
        </li>
      ))}
    </ol>
  );
}
