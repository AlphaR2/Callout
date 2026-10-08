// The end-of-show card for each trader, for everyone: where they finished, what they made after fees, round by round, and
// whether they went on. It is built from the public result only (the board everyone saw: names, places and realised
// profit after fees). A trader's trades, fills and account are never in it: those are the trader's own (the private card
// on their pass page).
import { Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { signedMoney } from '@/lib/format';

export interface ResultRound {
  heat: string;
  keep: number;
  rows: Array<{ rank: number; name: string; net: number; out: boolean }>;
}

interface Entry {
  heat: string;
  rank: number;
  of: number;
  net: number;
  out: boolean;
  keep: number;
}

/** one card's worth per trader, best first: the champion, then by the last round they played */
function cardsOf(rounds: ResultRound[], champion: string | null) {
  const by = new Map<string, Entry[]>();
  for (const r of rounds)
    for (const x of r.rows)
      by.set(x.name, [
        ...(by.get(x.name) ?? []),
        { heat: r.heat, rank: x.rank, of: r.rows.length, net: x.net, out: x.out, keep: r.keep },
      ]);
  return [...by.entries()]
    .map(([name, rs]) => {
      const last = rs[rs.length - 1]!;
      return {
        name,
        rounds: rs,
        last,
        net: rs.reduce((s, x) => s + x.net, 0),
        champion: name === champion,
      };
    })
    .sort(
      (a, b) =>
        Number(b.champion) - Number(a.champion) ||
        rounds.findIndex((r) => r.heat === b.last.heat) - rounds.findIndex((r) => r.heat === a.last.heat) ||
        a.last.rank - b.last.rank,
    );
}

export function TraderCards({
  rounds,
  champion,
  start,
  className,
}: {
  rounds: ResultRound[];
  champion: string | null;
  /** each trader's starting balance, when the format has one (Paper): for the return */
  start?: number | undefined;
  className?: string;
}) {
  const cards = cardsOf(rounds, champion);
  if (!cards.length) return null;
  return (
    <ul className={cn('grid gap-3 sm:grid-cols-2', className)} aria-label="The traders">
      {cards.map((c) => {
        const final = c.last.keep === 1;
        const verdict = c.champion
          ? 'Champion'
          : c.last.out
            ? final
              ? 'Did not win'
              : 'Did not advance'
            : final
              ? 'Finalist'
              : 'Through';
        const ret = start ? (c.net / start) * 100 : null;
        return (
          <li
            key={c.name}
            className={cn(
              'flex flex-col gap-3 rounded-card border bg-ink-900 p-4',
              c.champion ? 'border-volt/70' : 'border-ink-700',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[17px] font-semibold">{c.name}</span>
                <span className="ed-label-mono text-ink-500">
                  {c.champion ? 'Won the show' : `Finished #${c.last.rank} of ${c.last.of} · ${c.last.heat}`}
                </span>
              </div>
              <Pill tone={c.champion ? 'volt' : c.last.out ? 'neutral' : 'long'}>{verdict}</Pill>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span
                className={cn(
                  'font-mono text-[28px] leading-none font-bold tabular-nums',
                  c.net > 0 ? 'text-long' : c.net < 0 ? 'text-short' : 'text-paper',
                )}
              >
                {signedMoney(c.net)}
              </span>
              <span className="ed-label-mono text-ink-500">
                after fees{ret != null ? ` · ${ret >= 0 ? '+' : '−'}${Math.abs(ret).toFixed(2)}%` : ''}
              </span>
            </div>
            <ol className="divide-y divide-ink-700 border-t border-ink-700">
              {c.rounds.map((r) => (
                <li key={r.heat} className="flex items-center gap-3 py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1 truncate text-ink-300">{r.heat}</span>
                  <span className="font-mono text-ink-500">
                    #{r.rank}/{r.of}
                  </span>
                  <span
                    className={cn(
                      'w-20 text-right font-mono tabular-nums',
                      r.net > 0 ? 'text-long' : r.net < 0 ? 'text-short' : 'text-ink-300',
                    )}
                  >
                    {signedMoney(r.net)}
                  </span>
                </li>
              ))}
            </ol>
          </li>
        );
      })}
    </ul>
  );
}
