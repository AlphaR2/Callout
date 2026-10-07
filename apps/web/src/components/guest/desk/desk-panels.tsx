'use client';
// The desk's panels: the bout (where you stand in this round), the tabs under the chart (positions, fills, standings,
// the book), and your paper account. All of it is this seat's own account and the public board, nothing else.
import { Tabs } from 'radix-ui';
import { useState } from 'react';
import type { AccountState, MarketState, StandingsState } from '@earnduel/contract';
import { Countdown } from '@/components/show/countdown';
import { StandingsBoard } from '@/components/show/standings-board';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { money, pct, price, signedMoney } from '@/lib/format';
import type { LiveHandle } from '@/lib/live';
import type { ShowPosition } from '@/lib/show-clock';

const tone = (n: number) => (n > 0.004 ? 'text-long' : n < -0.004 ? 'text-short' : 'text-paper');

export function BoutCard({
  pos,
  offset,
  account,
  standings,
  seat,
}: {
  pos: ShowPosition;
  offset: number;
  account: AccountState | null;
  standings: StandingsState | null;
  seat: string | null;
}) {
  const rows = standings?.rows ?? [];
  const me = rows.find((r) => r.seat === seat);
  const leader = rows[0];
  const ahead = me && me.rank > 1 ? rows[me.rank - 2] : null;
  const net = account?.net ?? me?.net ?? 0;
  return (
    <section aria-label="This round" className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="ed-label-mono text-ink-500">
            {me ? `#${me.rank} of ${rows.length}` : '—'} · {pos.label}
          </span>
          <span className={cn('font-mono text-[34px] leading-none font-bold tabular-nums', tone(net))}>
            {signedMoney(net)}
          </span>
          <span className="ed-label-mono text-ink-500">
            Realised · open <span className={tone(account?.open ?? 0)}>{signedMoney(account?.open ?? 0)}</span>
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="ed-label-mono text-ink-500">
            {pos.paused ? 'Paused' : pos.kind === 'break' ? 'Next round' : 'Ends in'}
          </span>
          <Countdown
            to={pos.endsAt}
            offset={offset}
            paused={pos.paused}
            leftMs={pos.leftMs}
            label="Time left in the round"
            className="text-[32px] leading-none font-bold text-signal"
          />
        </div>
      </div>
      <div className="flex justify-between gap-3 border-t border-ink-700 pt-2.5 font-mono text-[12px] text-ink-500 uppercase">
        <span>
          Leader {leader ? <b className="text-paper">{leader.seat === seat ? 'You' : leader.name}</b> : '—'}{' '}
          {leader && signedMoney(leader.net)}
        </span>
        {ahead && (
          <span>
            Chasing <b className="text-paper">{ahead.name}</b> {signedMoney(ahead.net)}
          </span>
        )}
      </div>
    </section>
  );
}

export function AccountCard({ account }: { account: AccountState | null }) {
  if (!account) return null;
  const ret = account.start ? (account.net / account.start) * 100 : 0;
  return (
    <section
      aria-label="Your paper account"
      className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900 p-4"
    >
      <div className="flex items-center justify-between">
        <span className="ed-label-mono text-ink-300">Paper account</span>
        <Pill tone="amber">Paper money</Pill>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {[
          ['Equity', money(account.equity), 'text-paper'],
          ['Return', pct(ret), tone(ret)],
          ['Open P&L', signedMoney(account.open), tone(account.open)],
          ['Drawdown', `${account.drawdownPct.toFixed(1)}%`, account.drawdownPct > 10 ? 'text-amber' : 'text-paper'],
        ].map(([k, v, c]) => (
          <div key={k} className="flex flex-col gap-0.5">
            <dt className="ed-label-mono text-ink-500">{k}</dt>
            <dd className={cn('font-mono text-[17px] tabular-nums', c)}>{v}</dd>
          </div>
        ))}
      </dl>
      {account.locked && (
        <p role="alert" className="rounded-lg border border-amber/50 bg-amber/10 px-3 py-2 text-[14px] text-amber">
          {account.lockWhy ?? 'Your seat is locked by the 15% loss limit. Your realised profit stands.'}
        </p>
      )}
    </section>
  );
}

export function DeskTabs({
  account,
  market,
  standings,
  seat,
  send,
}: {
  account: AccountState | null;
  market: MarketState | null;
  standings: StandingsState | null;
  seat: string | null;
  send: LiveHandle['send'];
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const positions = account?.positions ?? [];
  async function close(sym?: string) {
    setBusy(sym ?? 'all');
    try {
      await send('close', sym ? { sym } : {});
      toast.ok(sym ? `Closing ${sym}` : 'Closing every position');
    } catch (e) {
      toast.error('Could not close', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  }
  const tab =
    'h-10 border-b-2 border-transparent px-1 text-[14px] font-semibold text-ink-500 data-[state=active]:border-paper data-[state=active]:text-paper hover:text-paper';
  return (
    <Tabs.Root defaultValue="positions" className="flex flex-col rounded-card border border-ink-700 bg-ink-900">
      <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4">
        <Tabs.List aria-label="Your trades and the board" className="flex gap-5 overflow-x-auto">
          <Tabs.Trigger value="positions" className={tab}>
            Positions{positions.length ? ` · ${positions.length}` : ''}
          </Tabs.Trigger>
          <Tabs.Trigger value="fills" className={tab}>
            Fills
          </Tabs.Trigger>
          <Tabs.Trigger value="standings" className={tab}>
            Standings
          </Tabs.Trigger>
          <Tabs.Trigger value="book" className={tab}>
            Order book
          </Tabs.Trigger>
        </Tabs.List>
        {positions.length > 0 && (
          <Button size="sm" variant="ghost" loading={busy === 'all'} onClick={() => close()}>
            Close all
          </Button>
        )}
      </div>
      <Tabs.Content value="positions" className="overflow-x-auto px-4 py-2">
        {positions.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-ink-500">No open positions.</p>
        ) : (
          <table className="w-full min-w-[560px] text-left font-mono text-[13px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                {['Market', 'Side', 'Size', 'Entry', 'Mark', 'P&L', 'Stop', 'Take', ''].map((h) => (
                  <th key={h} scope="col" className="py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.sym} className="border-t border-ink-700">
                  <td className="py-2.5 text-paper">{p.sym}</td>
                  <td className={p.side === 'long' ? 'text-long' : 'text-short'}>
                    {p.side === 'long' ? 'Long' : 'Short'}
                  </td>
                  <td className="tabular-nums">{Math.abs(p.qty).toFixed(3)}</td>
                  <td className="tabular-nums">{price(p.entry)}</td>
                  <td className="tabular-nums">{price(p.mark)}</td>
                  <td className={cn('tabular-nums', tone(p.pnl))}>{signedMoney(p.pnl)}</td>
                  <td className="text-ink-300 tabular-nums">{p.stop ? price(p.stop) : '—'}</td>
                  <td className="text-ink-300 tabular-nums">{p.take ? price(p.take) : '—'}</td>
                  <td className="text-right">
                    <Button size="sm" loading={busy === p.sym} onClick={() => close(p.sym)}>
                      Close
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tabs.Content>
      <Tabs.Content value="fills" className="max-h-[320px] overflow-auto px-4 py-2">
        {!account?.fills.length ? (
          <p className="py-6 text-center text-[14px] text-ink-500">No fills yet.</p>
        ) : (
          <table className="w-full min-w-[560px] text-left font-mono text-[13px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                {['Time', 'Market', 'Side', 'Size', 'Price', 'Fee', 'Realised', 'Why'].map((h) => (
                  <th key={h} scope="col" className="py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...account.fills].reverse().map((f) => (
                <tr key={f.id} className="border-t border-ink-700">
                  <td className="py-2 text-ink-500">
                    {new Intl.DateTimeFormat('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hourCycle: 'h23',
                    }).format(f.at)}
                  </td>
                  <td>{f.sym}</td>
                  <td className={f.side === 'buy' ? 'text-long' : 'text-short'}>{f.side === 'buy' ? 'Buy' : 'Sell'}</td>
                  <td className="tabular-nums">{f.qty.toFixed(3)}</td>
                  <td className="tabular-nums">{price(f.px)}</td>
                  <td className="text-ink-300 tabular-nums">{money(f.fee)}</td>
                  <td className={cn('tabular-nums', tone(f.realized))}>{f.realized ? signedMoney(f.realized) : '—'}</td>
                  <td className="text-ink-300">{f.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tabs.Content>
      <Tabs.Content value="standings" className="px-4 py-2">
        <StandingsBoard rows={standings?.rows ?? []} me={seat} />
      </Tabs.Content>
      <Tabs.Content value="book" className="px-4 py-2">
        <OrderBook market={market} />
      </Tabs.Content>
    </Tabs.Root>
  );
}

function OrderBook({ market }: { market: MarketState | null }) {
  const book = market?.book;
  if (!book)
    return <p className="py-6 text-center text-[14px] text-ink-500">The book appears when the market is live.</p>;
  const asks = book.asks.slice(0, 8).reverse(),
    bids = book.bids.slice(0, 8);
  const max = Math.max(1, ...asks.map((l) => l[1]), ...bids.map((l) => l[1]));
  const row = (l: [number, number], side: 'ask' | 'bid', i: number) => (
    <li key={side + i} className="relative flex justify-between px-2 py-0.5 font-mono text-[13px] tabular-nums">
      <span
        aria-hidden
        className={cn('absolute inset-y-0 right-0', side === 'ask' ? 'bg-short/15' : 'bg-long/15')}
        style={{ width: `${(l[1] / max) * 100}%` }}
      />
      <span className={cn('relative', side === 'ask' ? 'text-short' : 'text-long')}>{price(l[0])}</span>
      <span className="relative text-ink-300">{l[1].toFixed(3)}</span>
    </li>
  );
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-1 py-2" aria-label={`Order book for ${market?.sym}`}>
      <ol>{asks.map((l, i) => row(l, 'ask', i))}</ol>
      <p className="py-1 text-center font-mono text-[15px] font-bold text-paper tabular-nums">{price(market?.mid)}</p>
      <ol>{bids.map((l, i) => row(l, 'bid', i))}</ol>
    </div>
  );
}
