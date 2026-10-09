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
  /* the frame has loaded at least once: a host made after that (a new token, a re-render) connects at once, since no `load`
     will come to tell it */
  const loaded = useRef(false);
  const [state, setState] = useState<{ s: VcpState; why?: string }>({ s: 'connecting' });
  const venue = v.venue;
  const url = venue?.url ?? null;
  const origin = url ? new URL(url).origin : null;
  /* primitives, so the host is made again only when what it says changes, not when the invite is fetched again */
  const venueId = venue?.venue,
    venueName = venue?.name,
    launch = venue?.launch,
    account = venue?.account ?? null,
    start = venue?.start ?? null;

  useEffect(() => {
    if (!frame.current || !venueId || !venueName || !origin) return;
    const h = new VcpHost({
      frame: frame.current,
      origin,
      venue: { id: venueId, name: venueName },
      mode: 'player',
      session: async () => ({
        token: launch ? (await data(api.venueLaunch({ params: { token }, body: {} }), 200)).token : null,
        contest: v.room.id,
        contestName: v.room.name,
        seat: v.pass.seat ?? '',
        seatName: v.pass.name,
        account,
      }),
      config: {
        name: v.room.name,
        instruments: [],
        startBalance: start,
        maxOpen: 3,
        ddCap: PAPER_HOUSE.ddLock,
        rules: [
          'Ranked by P&L (open positions included); every position closes at the round’s end and the final score is realised profit after fees.',
          `A ${Math.round(PAPER_HOUSE.ddLock * 100)}% fall from your peak locks your seat.`,
        ],
      },
      onState: (s, why) => setState({ s, ...(why ? { why } : {}) }),
    });
    host.current = h;
    /* nothing of ours covers their page: the whole frame is theirs to lay out */
    h.update('overlay.zones', { zones: [{ id: 'full', x: 0, y: 0, w: 1, h: 1 }], units: 'fraction' });
    if (loaded.current) void h.connect();
    return () => {
      h.close();
      host.current = null;
    };
  }, [venueId, venueName, launch, account, start, origin, token, v.room.id, v.room.name, v.pass.seat, v.pass.name]);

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

  /* this seat as EarnDuel sees it (the board's figures: realised profit ranks, open is shown) and whether it is on air */
  const mine = live?.standings?.rows.find((r) => r.seat === v.pass.seat);
  const [net, open, rank, fills, out, onAir] = [mine?.net, mine?.open, mine?.rank, mine?.fills, mine?.out, mine?.onAir];
  useEffect(() => {
    const h = host.current;
    if (!h || net == null) return;
    h.update('account.update', {
      seat: v.pass.seat,
      name: v.pass.name,
      pnl: net,
      unreal: open ?? 0,
      trades: fills ?? 0,
      rank: rank ?? null,
      out: !!out,
    });
  }, [net, open, rank, fills, out, v.pass.seat, v.pass.name]);
  useEffect(() => {
    if (onAir != null) host.current?.update('focus', { onAir });
  }, [onAir]);
  /* the bell and a seat being put out, said in the widget in EarnDuel's words */
  const kind = live?.clock?.segment.kind;
  const said = useRef<{ kind?: string; out?: boolean }>({});
  useEffect(() => {
    const was = said.current.kind;
    said.current.kind = kind;
    if (kind === 'round' && was && was !== 'round')
      host.current?.update('announce', { text: 'The bell. Trading is open.', kind: 'bell' });
  }, [kind]);
  useEffect(() => {
    const was = said.current.out;
    said.current.out = !!out;
    if (out && !was && was !== undefined)
      host.current?.update('announce', { text: 'You are out: the loss limit was reached.', kind: 'out' });
  }, [out]);

  /* a partner's screen is framed here for paper contests only (NectarFi refuses a partner launch for real money) */
  if (venue?.frame === false)
    return (
      <p className="rounded-card border border-ink-700 bg-ink-900 p-6 text-ink-300">
        This contest trades real funds, so {venue.name}’s screen is not shown here: trade in {venue.name}’s own app.
      </p>
    );
  if (!venue || !url)
    return (
      <p className="rounded-card border border-ink-700 bg-ink-900 p-6 text-ink-300">
        Your venue account is not ready yet. Make it from your pass first.
      </p>
    );

  return (
    <div className="relative min-h-[520px] overflow-hidden rounded-card border border-ink-700 bg-ink-950 lg:min-h-[calc(100dvh-13rem)]">
      <iframe
        ref={frame}
        src={url}
        title={`${venue.name}, your trading screen`}
        onLoad={() => {
          loaded.current = true;
          void host.current?.connect();
        }}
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
