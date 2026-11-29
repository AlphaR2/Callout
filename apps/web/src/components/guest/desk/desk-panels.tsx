'use client';
// The tabs under the chart (fills, summary, standings, the book). All of it is this seat's own account and the public
// board, nothing else. The bout, the ticket, the account and the open trades are the trade panel's (trade-panel.tsx).
import { Tabs } from 'radix-ui';
import type { AccountState, MarketState, StandingsState } from '@earnduel/contract';
import { StandingsBoard } from '@/components/show/standings-board';
import { cn } from '@/lib/cn';
import { price, signedMoney } from '@/lib/format';
import type { LiveHandle } from '@/lib/live';
import { TradesList } from './trade-panel';

const tone = (n: number) => (n > 0.004 ? 'text-long' : n < -0.004 ? 'text-short' : 'text-paper');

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
  const tab =
    'h-10 shrink-0 border-b-2 border-transparent px-1 text-[12px] font-semibold whitespace-nowrap text-ink-500 data-[state=active]:border-paper data-[state=active]:text-paper hover:text-paper sm:text-[14px]';
  return (
    <Tabs.Root defaultValue="positions" className="flex flex-col rounded-card border border-ink-700 bg-ink-900">
      <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-2 sm:px-4">
        {/* a phone: the five tabs share the row at a smaller size, so Order book never wraps or scrolls */}
        <Tabs.List
          aria-label="Your trades and the board"
          className="flex w-full justify-between gap-1 overflow-x-auto sm:w-auto sm:justify-start sm:gap-5"
        >
          <Tabs.Trigger value="positions" className={tab}>
            Positions{account?.trades.length ? ` (${account.trades.length})` : ''}
          </Tabs.Trigger>
          <Tabs.Trigger value="fills" className={tab}>
            Fills
          </Tabs.Trigger>
          <Tabs.Trigger value="summary" className={tab}>
            Summary
          </Tabs.Trigger>
          <Tabs.Trigger value="standings" className={tab}>
            Standings
          </Tabs.Trigger>
          <Tabs.Trigger value="book" className={tab}>
            Order book
          </Tabs.Trigger>
        </Tabs.List>
      </div>
      <Tabs.Content value="positions" className="px-3 py-3 sm:px-4">
        <TradesList account={account} send={send} />
      </Tabs.Content>
      <Tabs.Content value="summary" className="px-3 py-3 sm:px-4">
        <TradeSummary account={account} edge={standings?.rows.find((r) => r.seat === seat)} />
      </Tabs.Content>
      <Tabs.Content value="fills" className="max-h-[320px] overflow-auto px-3 py-2 sm:px-4">
        {!account?.fills.length ? (
          <p className="py-6 text-center text-[14px] text-ink-500">No fills yet.</p>
        ) : (
          <table className="w-full min-w-[520px] text-left font-mono text-[12px] sm:min-w-[560px] sm:text-[13px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                {['Time', 'Market', 'Side', 'Size', 'Price', 'Realised', 'Why'].map((h) => (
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
                  <td className={cn('tabular-nums', tone(f.realized))}>{f.realized ? signedMoney(f.realized) : '—'}</td>
                  <td className="text-ink-300">{f.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tabs.Content>
      <Tabs.Content value="standings" className="px-3 py-2 sm:px-4">
        <StandingsBoard rows={standings?.rows ?? []} me={seat} score={standings?.score} />
      </Tabs.Content>
      <Tabs.Content value="book" className="px-3 py-2 sm:px-4">
        <OrderBook market={market} />
      </Tabs.Content>
    </Tabs.Root>
  );
}

/** How this seat's round has gone: the trades closed, how many made money, the best and the worst. Only this seat's own
 *  account. */
export function TradeSummary({
  account,
  edge,
}: {
  account: AccountState | null;
  /** this seat's standings row: in a Paper room it carries the Edge so far */
  edge?: { edge?: number | null | undefined; edgeOk?: boolean | undefined } | undefined;
}) {
  if (!account) return null;
  const st = account.stats;
  const rate = st.closed ? Math.round((st.wins / st.closed) * 100) : null;
  const rows: Array<[string, string, string]> = [
    ...(edge?.edgeOk !== undefined
      ? [
          ['Edge', edge.edge == null ? '—' : (edge.edge > 0 ? '+' : '') + edge.edge, 'text-paper'] as [
            string,
            string,
            string,
          ],
        ]
      : []),
    ['Realised', signedMoney(account.net), tone(account.net)],
    ['Unrealised', signedMoney(account.open), tone(account.open)],
    ['Trades closed', String(st.closed), 'text-paper'],
    ['Won · lost', `${st.wins} · ${st.losses}`, 'text-paper'],
    ['Win rate', rate == null ? '—' : `${rate}%`, 'text-paper'],
    ['Best close', st.best == null ? '—' : signedMoney(st.best), st.best == null ? 'text-paper' : tone(st.best)],
    ['Worst close', st.worst == null ? '—' : signedMoney(st.worst), st.worst == null ? 'text-paper' : tone(st.worst)],
    ['Deepest drawdown', `${st.maxDrawdownPct.toFixed(1)}%`, st.maxDrawdownPct > 10 ? 'text-amber' : 'text-paper'],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4" aria-label="Summary of your round">
      {rows.map(([k, v, c]) => (
        <div key={k} className="flex flex-col gap-0.5">
          <dt className="ed-label-mono text-ink-500">{k}</dt>
          <dd className={cn('font-mono text-[15px] tabular-nums sm:text-[17px]', c)}>{v}</dd>
        </div>
      ))}
    </dl>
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
    <li
      key={side + i}
      className="relative flex justify-between px-2 py-0.5 font-mono text-[11px] tabular-nums sm:text-[13px]"
    >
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
      <p className="py-1 text-center font-mono text-[13px] font-bold text-paper tabular-nums sm:text-[15px]">
        {price(market?.mid)}
      </p>
      <ol>{bids.map((l, i) => row(l, 'bid', i))}</ol>
    </div>
  );
}
