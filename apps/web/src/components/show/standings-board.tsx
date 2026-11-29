import type { StandingRow } from '@earnduel/contract';
import { Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { pct, signedMoney } from '@/lib/format';

/**
 * The board everyone may see: ranked by realised profit, open P&L shown, never ranked; a venue room (`score` 'pnl')
 * ranks by P&L, equity − start with open positions in it, shown with its per cent of start. A seat that is out
 * (locked by the 25% drawdown, or left) sits below with the reason; a venue score under review stays in, flagged.
 * A row that just changed rank shows which way it moved. A Paper room is ranked on Edge (Callout's engine, rows carry
 * `edge`/`edgeOk`): the Edge column comes first, then realised profit (28 Nov 2026).
 */
export function StandingsBoard({
  rows,
  me,
  compact = false,
  score = 'realized',
  className,
}: {
  rows: StandingRow[];
  me?: string | null;
  compact?: boolean;
  /** what `net` is: realised after fees (Paper) or P&L (a venue room) */
  score?: 'realized' | 'pnl' | undefined;
  className?: string;
}) {
  const pnl = score === 'pnl';
  /* ranked on Edge: an Edge that counts, or a dash (no trade yet, or too small to count) */
  const byEdge = rows.some((r) => r.edgeOk !== undefined);
  if (!rows.length)
    return <p className="py-6 text-center text-[14px] text-ink-500">The standings appear at the first bell.</p>;
  return (
    <table className={cn('w-full border-collapse text-left', className)}>
      <caption className="sr-only">
        {pnl
          ? 'Standings: ranked by P&L, open positions included'
          : byEdge
            ? 'Standings: ranked by Edge'
            : 'Standings: ranked by realised profit'}
      </caption>
      <thead>
        <tr className="ed-label-mono text-ink-500">
          <th scope="col" className="w-10 py-2 font-medium">
            #
          </th>
          <th scope="col" className="w-full py-2 font-medium">
            Trader
          </th>
          {byEdge && (
            <th scope="col" className="py-2 pl-2 text-right font-medium">
              Edge
            </th>
          )}
          <th scope="col" className="py-2 pl-2 text-right font-medium">
            {pnl ? 'P&L' : 'Realised'}
          </th>
          {!compact && (
            <th scope="col" className="hidden py-2 text-right font-medium sm:table-cell">
              {pnl ? 'Of which open' : 'Open'}
            </th>
          )}
          {!compact && (
            <th scope="col" className="hidden py-2 text-right font-medium sm:table-cell">
              Fills
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr
            key={r.seat}
            className={cn('border-t border-ink-700', r.seat === me && 'bg-ink-800', r.out && 'text-ink-500')}
            aria-current={r.seat === me ? 'true' : undefined}
          >
            <td className="py-2.5 pr-2 font-mono text-[14px] tabular-nums">
              {r.dq ? '—' : r.rank}
              {r.prev != null && r.prev !== r.rank && (
                <span
                  className={cn('ml-1 text-[11px]', r.rank < r.prev ? 'text-long' : 'text-short')}
                  aria-label={r.rank < r.prev ? `up from ${r.prev}` : `down from ${r.prev}`}
                >
                  {r.rank < r.prev ? '▲' : '▼'}
                </span>
              )}
            </td>
            <td className="w-full max-w-0 py-2.5 pr-2">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
                {/* a phone: the name has the whole line (smaller, so a long handle fits); the pills wrap under it */}
                <span className="max-w-full min-w-0 basis-full truncate text-[14px] font-semibold sm:flex-1 sm:basis-0 sm:text-base">
                  {r.name}
                </span>
                {r.seat === me && <Pill tone="signal">You</Pill>}
                {r.onAir && (
                  <Pill tone="short" dot>
                    On air
                  </Pill>
                )}
                {r.locked ? (
                  <Pill tone="amber">Locked</Pill>
                ) : r.dq ? (
                  <Pill tone="amber">Out · time rule</Pill>
                ) : r.out ? (
                  <Pill>Out</Pill>
                ) : r.held ? (
                  <Pill tone="amber">Under review</Pill>
                ) : null}
                {r.openPct != null && (
                  <span
                    className={cn('shrink-0 font-mono text-[11px] font-normal', r.dq ? 'text-amber' : 'text-ink-500')}
                  >
                    open {Math.round(r.openPct)}%
                  </span>
                )}
              </span>
            </td>
            {byEdge && (
              <td className="py-2.5 text-right font-mono text-[13px] font-medium tabular-nums sm:text-[15px]">
                {r.edgeOk && r.edge != null ? (r.edge > 0 ? '+' : '') + r.edge : '—'}
              </td>
            )}
            <td
              className={cn(
                'py-2.5 text-right font-mono text-[13px] font-medium tabular-nums sm:text-[15px]',
                r.net > 0 ? 'text-long' : r.net < 0 ? 'text-short' : 'text-paper',
              )}
            >
              {signedMoney(r.net)}
              {pnl && r.pct != null && <span className="block text-[11px] font-normal text-ink-500">{pct(r.pct)}</span>}
              {/* a phone has no Open column: the open figure (it moves with the price) sits under Realised, so the board
                  is live there too */}
              {!compact && (
                <span
                  className={cn(
                    'block text-[11px] font-normal whitespace-nowrap sm:hidden',
                    r.open > 0.004 ? 'text-long' : r.open < -0.004 ? 'text-short' : 'text-ink-500',
                  )}
                  title="Open trades: counts once closed"
                >
                  open {signedMoney(r.open)}
                </span>
              )}
            </td>
            {!compact && (
              <td className="hidden py-2.5 text-right font-mono text-[14px] text-ink-300 tabular-nums sm:table-cell">
                {signedMoney(r.open)}
              </td>
            )}
            {!compact && (
              <td className="hidden py-2.5 text-right font-mono text-[14px] text-ink-300 tabular-nums sm:table-cell">
                {r.fills}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
