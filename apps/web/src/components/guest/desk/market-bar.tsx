'use client';
// The market bar and the chart toolbar of the founder's trade panel: a picker with a search box, the mark price, the
// session change, where the prices come from (and why a market is paused), then the timeframe chips and the OHLC line
// of the candle under the cursor's row (the last one).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AccountState, Candle, MarketState } from '@earnduel/contract';
import { money, pct, price } from '@/lib/format';
import { cn } from '@/lib/cn';
import './desk.css';

export { foldCandles } from './candles';

/** the server keeps 5-second candles; the chart can show them folded into longer ones */
export const TIMEFRAMES = [
  { id: '5s', ms: 5_000 },
  { id: '15s', ms: 15_000 },
  { id: '1m', ms: 60_000 },
  { id: '5m', ms: 300_000 },
] as const;
export type TimeframeId = (typeof TIMEFRAMES)[number]['id'];

const STATUS: Record<MarketState['status'], { text: string; tone: 'live' | 'warn' | 'bad' | '' }> = {
  live: { text: 'LIVE', tone: 'live' },
  rehearsal: { text: 'REHEARSAL PRICES', tone: 'warn' },
  stale: { text: 'FEED PAUSED', tone: 'warn' },
  nobook: { text: 'NO BOOK', tone: 'warn' },
  diverged: { text: 'PRICE CHECK FAILED', tone: 'bad' },
};

export function MarketBar({
  markets,
  market,
  onPick,
  onListOpen,
  paper,
  account,
}: {
  markets: MarketState[];
  market: MarketState | null;
  onPick(sym: string): void;
  /** the list opened or closed (the desk asks for the other markets' prices only while it is open) */
  onListOpen?(open: boolean): void;
  paper: boolean;
  /** the seat's own account: its In trades and Available figures sit at the end of the bar */
  account?: AccountState | null;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    onListOpen?.(open);
  }, [open, onListOpen]);
  const [q, setQ] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  const shown = useMemo(
    () => markets.filter((m) => !q.trim() || m.sym.toLowerCase().includes(q.trim().toLowerCase())),
    [markets, q],
  );
  const st = market ? STATUS[market.status] : null;
  return (
    <div className="dk-card dk-bar">
      <button
        type="button"
        className="dk-pickb"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={markets.length < 2}
        onClick={() => setOpen((o) => !o)}
      >
        {market?.sym ?? '—'} <em>PERP</em>
        {markets.length > 1 && <i aria-hidden>▾</i>}
      </button>
      <span className="dk-px">{price(market?.mid)}</span>
      {market?.sessionChangePct != null && (
        <span className={cn('dk-chg', market.sessionChangePct >= 0 ? 'up' : 'dn')}>
          Session {pct(market.sessionChangePct)}
        </span>
      )}
      {paper && <span className="dk-sim">PAPER</span>}
      {st && market && (
        <span className="dk-pill" data-tone={st.tone}>
          {market.venue.toUpperCase()} · {st.text}
        </span>
      )}
      {market?.why && market.status !== 'live' && <span className="dk-why">{market.why}</span>}
      {account && (
        <span className="dk-acctbar" aria-label="My account">
          <span>
            <i className="dk-lbl">In trades</i>
            <b className="dk-num">{money(account.used).replace(/\.00$/, '')}</b>
          </span>
          <span>
            <i className="dk-lbl">Available to trade</i>
            <b className={cn('dk-num', account.available < 0 && 'dn')}>
              {money(account.available).replace(/\.00$/, '')}
            </b>
          </span>
        </span>
      )}
      {open && (
        <div className="dk-pick" role="dialog" aria-label="Choose a market">
          <div className="dk-pick-h">
            <input
              ref={field}
              className="dk-pick-in"
              placeholder="Search markets"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search markets"
            />
            <button type="button" className="dk-x" aria-label="Close the list" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          <div className="dk-pick-l" role="listbox" aria-label="Markets">
            {shown.length === 0 && <p className="dk-why">No market matches.</p>}
            {shown.map((m) => (
              <button
                key={m.sym}
                type="button"
                role="option"
                aria-selected={m.sym === market?.sym}
                onClick={() => {
                  onPick(m.sym);
                  setOpen(false);
                  setQ('');
                }}
              >
                <b>{m.sym}-PERP</b>
                <span>{price(m.mid)}</span>
                {/* the session's change; a market that is paused says so instead */}
                {m.status === 'live' || m.status === 'rehearsal' ? (
                  <i className={m.sessionChangePct == null ? '' : m.sessionChangePct >= 0 ? 'up' : 'dn'}>
                    {m.sessionChangePct == null ? '—' : pct(m.sessionChangePct)}
                  </i>
                ) : (
                  <i className="off">PAUSED</i>
                )}
                <em title="The most leverage this market allows">{m.maxLeverage}×</em>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ChartToolbar({ tf, onTf, last }: { tf: TimeframeId; onTf(t: TimeframeId): void; last: Candle | null }) {
  const f = (n: number) => price(n);
  return (
    <div className="dk-tb">
      <div className="dk-tfs" role="group" aria-label="Candle size">
        {TIMEFRAMES.map((t) => (
          <button key={t.id} type="button" className="dk-chip" aria-pressed={tf === t.id} onClick={() => onTf(t.id)}>
            {t.id}
          </button>
        ))}
      </div>
      {last && (
        <span className="dk-ohlc dk-num" aria-label="The latest candle">
          O {f(last.o)} · H {f(last.h)} · L {f(last.l)} · C{' '}
          <b className={last.c >= last.o ? 'up' : 'dn'}>{f(last.c)}</b>
        </span>
      )}
    </div>
  );
}
