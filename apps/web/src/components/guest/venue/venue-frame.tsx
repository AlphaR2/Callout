'use client';
// The venue's own trading screen inside the desk (VCP 1.0). The frame is sandboxed, talks to us over a private channel,
// starts from a fresh single-use launch token each time it loads, and follows our clock and trading state. Its numbers
// are the player's own; what ranks comes from the venue's signed server events, never from this frame.
import { useEffect, useRef, useState } from 'react';
import { PAPER_HOUSE } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { api, data } from '@/lib/api';
import type { LiveState } from '@/lib/live';
import { VcpHost, type VcpState } from '@/lib/vcp';
import type { InviteView } from '../guest-pass';

export function VenueFrame({ v, token, live }: { v: InviteView; token: string; live?: LiveState }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<VcpHost | null>(null);
  const [state, setState] = useState<{ s: VcpState; why?: string }>({ s: 'connecting' });
  const venue = v.venue;
  const url = venue?.url ?? null;
  const origin = url ? new URL(url).origin : null;

  useEffect(() => {
    if (!frame.current || !venue || !origin) return;
    const h = new VcpHost({
      frame: frame.current,
      origin,
      venue: { id: venue.venue, name: venue.name },
      mode: 'player',
      session: async () => ({
        token: venue.launch ? (await data(api.venueLaunch({ params: { token }, body: {} }), 200)).token : null,
        contest: v.room.id,
        contestName: v.room.name,
        seat: v.pass.seat ?? '',
        seatName: v.pass.name,
        account: venue.account,
      }),
      config: {
        name: v.room.name,
        instruments: [],
        startBalance: venue.start,
        maxOpen: 3,
        ddCap: PAPER_HOUSE.ddLock,
        rules: [
          'Ranked by realised profit after fees; open P&L is shown, never ranked.',
          `A ${Math.round(PAPER_HOUSE.ddLock * 100)}% fall from your peak locks your seat.`,
        ],
      },
      onState: (s, why) => setState({ s, ...(why ? { why } : {}) }),
    });
    host.current = h;
    const onLoad = () => void h.connect();
    const f = frame.current;
    f.addEventListener('load', onLoad);
    return () => {
      f.removeEventListener('load', onLoad);
      h.close();
      host.current = null;
    };
  }, [venue, origin, token, v.room.id, v.room.name, v.pass.seat, v.pass.name]);

  /* our clock, trading state, standings and focus, as they change */
  useEffect(() => {
    const h = host.current;
    if (!h || !live?.clock) return;
    const c = live.clock;
    const left = c.paused ? (c.leftMs ?? 0) : c.endsAt ? Math.max(0, c.endsAt - (Date.now() + live.offset)) : 0;
    h.update('clock.frame', {
      name: c.segment.label,
      leftMs: left,
      kind: c.segment.kind === 'idle' || c.segment.kind === 'result' ? 'pre' : c.segment.kind,
      txt: c.segment.label,
      tone: c.segment.kind === 'round' ? 'live' : 'calm',
    });
    h.update('trading.state', {
      state: c.segment.kind === 'round' && !c.paused ? 'open' : c.segment.kind === 'result' ? 'closed' : 'locked',
      why: c.segment.kind === 'round' ? (c.paused ? 'The host paused the clock' : '') : 'Trading opens at the bell',
    });
  }, [live?.clock, live?.offset]);
  useEffect(() => {
    const h = host.current;
    if (!h || !live?.standings) return;
    h.update('standings.update', {
      rows: live.standings.rows
        .slice(0, 6)
        .map((r) => ({ rank: r.rank, seat: r.seat, name: r.name, pnl: r.net, out: r.out })),
      delayed: true,
    });
  }, [live?.standings]);

  if (!venue || !url)
    return (
      <p className="rounded-card border border-ink-700 bg-ink-900 p-6 text-ink-300">
        Your venue account is not ready yet. Make it from your pass first.
      </p>
    );

  return (
    <div className="relative min-h-[520px] overflow-hidden rounded-card border border-ink-700 bg-ink-950 lg:min-h-[640px]">
      <iframe
        ref={frame}
        src={url}
        title={`${venue.name}, your trading screen`}
        sandbox="allow-scripts allow-same-origin allow-popups"
        referrerPolicy="no-referrer"
        allow="clipboard-write"
        className="absolute inset-0 size-full border-0"
      />
      {state.s !== 'ready' && (
        <div className="absolute inset-0 grid place-items-center bg-ink-950/90 p-6 text-center" role="status">
          <div className="flex max-w-sm flex-col items-center gap-3">
            <span
              aria-hidden
              className="grid size-12 place-items-center rounded-xl bg-ink-800 font-mono text-[20px] font-bold text-paper"
            >
              {venue.brand.letter}
            </span>
            <p className="font-semibold">
              {state.s === 'connecting'
                ? `Opening ${venue.name}…`
                : state.s === 'replaced'
                  ? `${venue.name} is open in another window`
                  : state.s === 'version'
                    ? `${venue.name} cannot open here`
                    : `${venue.name} is not answering`}
            </p>
            {state.why && <p className="text-[14px] text-ink-300">{state.why}</p>}
            {(state.s === 'fault' || state.s === 'replaced') && (
              <Button onClick={() => frame.current && (frame.current.src = url)}>
                {state.s === 'replaced' ? 'Use it here' : 'Try again'}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
