'use client';
// A trader's own card at the end of the show: where they finished, what they realised, how each
// round went, and how they traded (trades closed, won and lost, best and worst, deepest drawdown). It is built from
// this seat's own account (which only this seat is ever sent) and the room's public result, so it lives on the trader's
// pass page and nowhere else: what everyone else sees is the public card (show/trader-cards.tsx).
import type { AccountState, Room } from '@earnduel/contract';
import { Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { signedMoney } from '@/lib/format';
import { TradeSummary } from './desk/desk-panels';
import { useSeatResult } from './desk/round-timer';

export function TraderCard({
  room,
  account,
  seat,
  name,
}: {
  room: Room | null;
  account: AccountState | null;
  seat: string | null;
  name: string;
}) {
  const r = useSeatResult(room, seat);
  if (!room || !seat) return null;
  const played = room.heats
    .filter((h) => h.seats.includes(seat) && h.state === 'done')
    .flatMap((h) =>
      h.rounds
        .filter((x) => x.state === 'done' && x.result)
        .map((x) => {
          const row = x.result!.find((y) => y.seat === seat);
          return row
            ? {
                heat: h.name,
                rank: row.rank,
                of: x.result!.length,
                net: row.net ?? 0,
                out: !!row.out,
                edge: row.edgeOk ? (row.edge ?? null) : undefined,
                ranked: row.edgeOk !== undefined,
              }
            : null;
        }),
    )
    .filter((x): x is NonNullable<typeof x> => !!x);
  if (!played.length && !account) return null;
  const net = account ? account.net : played.reduce((s, x) => s + x.net, 0);
  const verdict = r?.champion
    ? 'Champion'
    : r
      ? r.final
        ? r.through
          ? 'Finalist'
          : 'Did not win'
        : r.through
          ? 'Through'
          : 'Out'
      : null;
  return (
    <section
      aria-label="Your performance"
      className={cn(
        'flex flex-col gap-4 rounded-card border bg-ink-900 p-5',
        r?.champion ? 'border-volt/70' : 'border-ink-700',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="ed-label-mono text-ink-500">Your performance · seat {seat}</span>
          <span className="truncate text-[22px] font-semibold">{name}</span>
          {r && (
            <span className="text-[14px] text-ink-300">
              {r.champion ? 'You won the show.' : `Finished ${r.rank} of ${r.of} in ${r.heat}.`}
            </span>
          )}
        </div>
        {verdict && <Pill tone={r?.champion ? 'volt' : r?.through ? 'long' : 'neutral'}>{verdict}</Pill>}
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span
          className={cn(
            'font-mono text-[40px] leading-none font-bold tabular-nums',
            net > 0 ? 'text-long' : net < 0 ? 'text-short' : 'text-paper',
          )}
        >
          {signedMoney(net)}
        </span>
        <span className="ed-label-mono text-ink-500">realised profit</span>
      </div>
      {played.length > 0 && (
        <ol className="divide-y divide-ink-700 border-t border-ink-700" aria-label="Round by round">
          {played.map((x) => (
            <li key={x.heat} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[14px]">
              <span className="min-w-[8rem] flex-1 text-ink-300 sm:truncate">{x.heat}</span>
              <span className="font-mono text-ink-500">
                #{x.rank}/{x.of}
              </span>
              {x.ranked && (
                <span className="text-right font-mono tabular-nums sm:w-12" title="Edge">
                  <span className="mr-1 text-[11px] text-ink-500 sm:hidden">Edge</span>
                  {x.edge == null ? '—' : (x.edge > 0 ? '+' : '') + x.edge}
                </span>
              )}
              <span
                className={cn(
                  'text-right font-mono tabular-nums sm:w-24',
                  x.net > 0 ? 'text-long' : x.net < 0 ? 'text-short' : 'text-ink-300',
                )}
              >
                {signedMoney(x.net)}
              </span>
              <Pill tone={x.out ? 'neutral' : 'long'}>{x.out ? 'Out' : 'Through'}</Pill>
            </li>
          ))}
        </ol>
      )}
      {account && (
        <div className="border-t border-ink-700 pt-4">
          <span className="ed-label-mono mb-3 block text-ink-500">How you traded</span>
          <TradeSummary account={account} />
        </div>
      )}
    </section>
  );
}
