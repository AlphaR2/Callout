'use client';
// A page to watch EarnDuel's side of a venue iframe work without the partner: the same iframe attributes and the same VCP host
// as the guest's desk (lib/vcp.ts), a made-up session and a ticking clock, and the stand-in widget at /dev/vcp-widget.
// What it shows: the handshake going from "connecting" to "ready", the launch token arriving, the clock, trading state,
// standings and announcements reaching the page, and the page's own messages (intent, refresh, fault, replaced) coming back.
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useHydrated } from '@/lib/hydrated';
import { VcpHost, type VcpState } from '@/lib/vcp';

const TRADING = ['open', 'close_only', 'locked', 'closed'] as const;

export function VcpHarness() {
  const hydrated = useHydrated();
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<VcpHost | null>(null);
  const loaded = useRef(false);
  const [state, setState] = useState<{ s: VcpState; why?: string }>({ s: 'connecting' });
  const [intents, setIntents] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [trading, setTrading] = useState<(typeof TRADING)[number]>('locked');
  const src = hydrated ? `/dev/vcp-widget?mode=player&p=${encodeURIComponent(window.location.origin)}` : null;

  useEffect(() => {
    if (!hydrated || !frame.current) return;
    const h = new VcpHost({
      frame: frame.current,
      origin: window.location.origin,
      venue: { id: 'standin', name: 'Stand-in venue' },
      mode: 'player',
      session: async () => {
        setTokens((n) => n + 1);
        return {
          token: 'dev.' + Math.random().toString(36).slice(2) + '.launch-token',
          contest: 'rm_dev',
          contestName: 'Dev contest',
          seat: 'C-02',
          seatName: 'Dev trader',
          account: 'nacc_dev',
        };
      },
      config: {
        name: 'Dev contest',
        instruments: [],
        startBalance: 10000,
        maxOpen: 3,
        ddCap: 0.25,
        rules: ['Ranked by realised profit after fees.'],
      },
      onState: (s, why) => setState({ s, ...(why ? { why } : {}) }),
      onIntent: () => setIntents((n) => n + 1),
    });
    host.current = h;
    h.update('overlay.zones', { zones: [{ id: 'full', x: 0, y: 0, w: 1, h: 1 }], units: 'fraction' });
    h.update('standings.update', {
      rows: [
        { rank: 1, seat: 'C-03', name: 'Ada', pnl: 41.2, out: false },
        { rank: 2, seat: 'C-02', name: 'Dev trader', pnl: 12.5, out: false },
        { rank: 3, seat: 'C-04', name: 'Ben', pnl: -8.1, out: false },
      ],
      delayed: true,
    });
    h.update('account.update', {
      seat: 'C-02',
      name: 'Dev trader',
      pnl: 12.5,
      unreal: 3.1,
      trades: 4,
      rank: 2,
      out: false,
    });
    h.update('focus', { onAir: false });
    if (loaded.current) void h.connect();
    const t0 = Date.now();
    const tick = setInterval(
      () =>
        h.update('clock.frame', {
          name: 'Round 1',
          leftMs: Math.max(0, 300_000 - (Date.now() - t0)),
          kind: 'round',
          txt: 'Round 1',
          tone: 'live',
        }),
      1_000,
    );
    return () => {
      clearInterval(tick);
      h.close();
      host.current = null;
    };
  }, [hydrated]);

  useEffect(() => {
    host.current?.update('trading.state', { state: trading, why: trading === 'open' ? '' : 'Set from the dev page' });
  }, [trading]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
      <h1 className="ed-heading-m">The venue iframe, EarnDuel’s side (development)</h1>
      <p className="text-ink-300">
        This is the same iframe and the same VCP host the guest’s desk uses, against a stand-in for the venue’s page.
        The status below should go from <b>connecting</b> to <b>ready</b> within a second.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-[14px]" role="status" aria-live="polite">
        <span className="ed-label-mono text-ink-500">Host</span>
        <b className={state.s === 'ready' ? 'text-long' : state.s === 'connecting' ? 'text-amber' : 'text-short'}>
          {state.s}
        </b>
        {state.why && <span className="text-ink-300">· {state.why}</span>}
        <span className="text-ink-500">
          · tokens made: {tokens} · intents received: {intents}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {TRADING.map((t) => (
          <Button key={t} size="sm" variant={trading === t ? 'primary' : 'ghost'} onClick={() => setTrading(t)}>
            Trading: {t}
          </Button>
        ))}
        <Button
          size="sm"
          onClick={() => host.current?.update('announce', { text: 'The bell. Trading is open.', kind: 'bell' })}
        >
          Announce
        </Button>
        <Button size="sm" onClick={() => frame.current && src && (frame.current.src = src)}>
          Reload the frame
        </Button>
      </div>
      <div className="relative min-h-[560px] overflow-hidden rounded-card border border-ink-700 bg-ink-950">
        {src && (
          <iframe
            ref={frame}
            src={src}
            title="Stand-in venue, the trading screen"
            onLoad={() => {
              loaded.current = true;
              void host.current?.connect();
            }}
            sandbox="allow-scripts allow-same-origin allow-popups"
            referrerPolicy="no-referrer"
            allow="clipboard-write"
            className="absolute inset-0 size-full border-0"
          />
        )}
      </div>
    </main>
  );
}
