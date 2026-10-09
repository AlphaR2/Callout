'use client';
// A venue room's board for the host: what the venue's signed server events say (ranked by realised profit;
// open P&L shown, never ranked), the trading window the venue enforces, and the host's controls over it.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Room, VenueExposure, VenueTapeItem } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { inputClass } from '@/components/ui/field';
import { Card, Notice, Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { money, pct, price, signedMoney } from '@/lib/format';

const STATE_LABEL = { open: 'Open', locked: 'Locked', close_only: 'Close only', closed: 'Closed' } as const;
const qty = (n: number) => String(Number(n.toPrecision(6)));

/** one open position: side, market, size and leverage, entry against the mark, open P&L */
function Exposure({ x }: { x: VenueExposure }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] text-ink-300 tabular-nums">
      <Pill tone={x.side === 'long' ? 'long' : 'short'}>
        {x.side} {x.market}
      </Pill>
      <span>
        {qty(x.qty)}
        {x.lev ? ` · ${x.lev}×` : ''}
      </span>
      <span>
        {price(x.entry)} → {price(x.mark)}
      </span>
      <span className={x.upnl > 0.004 ? 'text-long' : x.upnl < -0.004 ? 'text-short' : ''}>{signedMoney(x.upnl)}</span>
    </span>
  );
}

const DID: Record<VenueTapeItem['action'], string> = {
  open: 'opened',
  add: 'added to',
  reduce: 'cut',
  close: 'closed',
};
const CLOSED_BY: Partial<
  Record<NonNullable<VenueTapeItem['trigger']>, { word: string; tone: 'short' | 'amber' | 'long' | 'neutral' }>
> = {
  liquidation: { word: 'Liquidated', tone: 'short' },
  stop: { word: 'Stop', tone: 'amber' },
  take_profit: { word: 'Take profit', tone: 'long' },
  flatten: { word: 'Flatten', tone: 'neutral' },
  seat_out: { word: 'Seat out', tone: 'neutral' },
};

/** the room's latest fills, newest first: who did what, at what price, and what closed it */
function Tape({ items }: { items: VenueTapeItem[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <Eyebrow tone="muted">The tape · latest fills</Eyebrow>
      <ul className="flex flex-col gap-1.5 text-[13px]">
        {items.map((t) => {
          const by = t.trigger ? CLOSED_BY[t.trigger] : undefined;
          const closing = t.action === 'close' || t.action === 'reduce';
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {by && <Pill tone={by.tone}>{by.word}</Pill>}
              <span className="font-semibold">@{t.handle ?? t.seat}</span>
              <span className="text-ink-300">{DID[t.action]}</span>
              <span className={cn('font-mono uppercase', t.side === 'long' ? 'text-long' : 'text-short')}>
                {t.side}
              </span>
              <span className="font-mono tabular-nums">
                {qty(t.qty)} {t.market} @ {price(t.price)}
              </span>
              {closing && (
                <span className={cn('font-mono tabular-nums', t.realized >= 0 ? 'text-long' : 'text-short')}>
                  {signedMoney(t.realized)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function VenueBoard({ room, token }: { room: Room; token: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['venue-board', room.id],
    queryFn: async () =>
      (await data(api.venueBoard({ params: { id: room.id }, extraHeaders: bearer(token) }), 200)).board,
    refetchInterval: 2_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [line, setLine] = useState('');
  const b = q.data;

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.ok(ok);
      await qc.invalidateQueries({ queryKey: ['venue-board', room.id] });
    } catch (e) {
      toast.error('The venue did not take it', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  const trading = (state: 'open' | 'locked' | 'close_only') =>
    act(
      state,
      () => data(api.venueTrading({ params: { id: room.id }, body: { state }, extraHeaders: bearer(token) }), 200),
      `Trading ${STATE_LABEL[state].toLowerCase()}`,
    );

  if (!b) return <div aria-hidden className="h-48 animate-pulse rounded-card border border-ink-700 bg-ink-900" />;
  const st = b.trading.state;
  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6" label={`${b.venue.name} board`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-ink-700 font-mono font-bold">
            {b.venue.brand.letter}
          </span>
          <div className="flex flex-col">
            <Eyebrow tone="muted">{b.venue.name} · from the venue’s signed events</Eyebrow>
            <span className="text-[14px] text-ink-300">
              {b.scoring === 'final'
                ? 'Round settled: ranked by the final score, realised profit after fees (P&L once flat).'
                : 'Ranked by P&L (equity − start, open positions included). The round’s end closes every position; the final score is realised profit after fees.'}
            </span>
          </div>
        </div>
        <Pill tone={st === 'open' ? 'long' : st === 'closed' ? 'neutral' : 'amber'} dot>
          Trading {STATE_LABEL[st].toLowerCase()}
        </Pill>
      </div>

      {st !== 'closed' && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={st === 'open' ? 'secondary' : 'primary'}
            disabled={st === 'open'}
            loading={busy === 'open'}
            onClick={() => trading('open')}
          >
            Open trading
          </Button>
          <Button
            size="sm"
            disabled={st === 'close_only'}
            loading={busy === 'close_only'}
            onClick={() => trading('close_only')}
          >
            Closes only
          </Button>
          <Button size="sm" disabled={st === 'locked'} loading={busy === 'locked'} onClick={() => trading('locked')}>
            Lock
          </Button>
          <Button
            size="sm"
            variant="danger"
            loading={busy === 'flatten'}
            onClick={() =>
              act(
                'flatten',
                () => data(api.venueFlatten({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200),
                'Every position is closing at the venue',
              )
            }
          >
            Flatten everyone
          </Button>
        </div>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!line.trim()) return;
          void act(
            'announce',
            () =>
              data(
                api.venueAnnounce({
                  params: { id: room.id },
                  body: { text: line.trim().slice(0, 100), kind: 'info' },
                  extraHeaders: bearer(token),
                }),
                200,
              ),
            'Shown on every player’s venue screen',
          ).then(() => setLine(''));
        }}
      >
        <input
          className={cn(inputClass, 'h-10')}
          maxLength={100}
          placeholder="A line for every player’s venue screen"
          aria-label="Announcement"
          value={line}
          onChange={(e) => setLine(e.target.value)}
        />
        <Button type="submit" size="sm" loading={busy === 'announce'} className="h-10">
          Announce
        </Button>
      </form>

      {b.rows.length === 0 ? (
        <p className="py-4 text-center text-[14px] text-ink-500">
          No venue accounts yet. Each player makes theirs from their pass.
        </p>
      ) : (
        <table className="w-full text-left">
          <caption className="sr-only">{b.venue.name} standings</caption>
          <thead className="ed-label-mono text-ink-500">
            <tr>
              <th className="py-2 font-medium">#</th>
              <th className="py-2 font-medium">Player · holding</th>
              <th className="py-2 text-right font-medium">P&amp;L</th>
              <th className="py-2 text-right font-medium">Realised, after fees</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Open</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Equity</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Fills</th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r) => (
              <tr key={r.account} className="border-t border-ink-700">
                <td className="py-2.5 font-mono text-[14px]">{r.rank}</td>
                <td className="py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[12px] text-ink-500">{r.seat}</span>
                    <span className="font-semibold">{r.handle}</span>
                    {r.out ? <Pill tone="short">Out</Pill> : r.held ? <Pill tone="amber">Under review</Pill> : null}
                    {r.drawdownPct != null && r.drawdownPct >= 5 && !r.out && (
                      <Pill tone={r.drawdownPct >= 10 ? 'short' : 'amber'}>DD {r.drawdownPct.toFixed(1)}%</Pill>
                    )}
                  </span>
                  {r.exposure && r.exposure.length > 0 ? (
                    <span className="mt-1.5 flex flex-col gap-1">
                      {r.exposure.map((x) => (
                        <Exposure key={x.market + x.side} x={x} />
                      ))}
                    </span>
                  ) : (
                    <span className="mt-1 block text-[12px] text-ink-500">Flat</span>
                  )}
                </td>
                <td
                  className={cn(
                    'py-2.5 text-right font-mono tabular-nums',
                    (r.pnl ?? r.net) >= 0 ? 'text-long' : 'text-short',
                  )}
                >
                  {signedMoney(r.pnl ?? r.net)}
                  {r.pnlPct != null && <span className="block text-[12px] text-ink-500">{pct(r.pnlPct)}</span>}
                </td>
                <td className="py-2.5 text-right font-mono text-ink-300 tabular-nums">{signedMoney(r.net)}</td>
                <td className="hidden py-2.5 text-right font-mono text-ink-300 tabular-nums sm:table-cell">
                  {signedMoney(r.open)}
                </td>
                <td className="hidden py-2.5 text-right font-mono text-ink-300 tabular-nums sm:table-cell">
                  {money(r.equity)}
                </td>
                <td className="hidden py-2.5 text-right font-mono text-ink-300 tabular-nums sm:table-cell">
                  {r.fills}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Tape items={b.tape ?? []} />
      {b.rows.some((r) => r.held) && (
        <Notice tone="warn" title="A score is under review">
          The venue’s own books and EarnDuel’s count of its fills disagree for a seat. The seat stays in the round; its
          score is flagged until they match again.
        </Notice>
      )}
      {b.audit.length > 0 && (
        <details className="text-[13px] text-ink-500">
          <summary className="cursor-pointer">What the venue link noticed ({b.audit.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {b.audit.map((a, i) => (
              <li key={i}>{a.note}</li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
