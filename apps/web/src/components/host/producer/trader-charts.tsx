'use client';
// The host's view of each trader's chart: the market they are on, its latest candles, and their open trades drawn as lines
// (entry, liquidation, stop, take-profit), with realised and unrealised profit under it. A trader's chart and account are
// never shown to another trader (docs/RULES.md rule 2); the founder decided on 8 Oct 2026 that the host's console may show
// them, so this is for the console only. Every figure comes from the server's `seatChart` route (the host's token).
import type { Seat, StandingRow, TerminalFacts } from '@earnduel/contract';
import { useSeatChartQuery } from '@/store/api';
import { Notice, Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/cn';

const W = 320;
const H = 132;
const PAD_Y = 10;

const money = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + '$' + Math.abs(n).toFixed(2);
const price = (n: number) => String(Number(n.toPrecision(6)));
const tone = (n: number) => (n > 0 ? 'text-long' : n < 0 ? 'text-short' : 'text-ink-300');

interface Line {
  y: number;
  label: string;
  kind: 'entry' | 'liq' | 'stop' | 'take';
  /** the line is beyond the chart's range and is pinned to its edge: the label says which way */
  edge: 'up' | 'down' | null;
}

/** the chart: candles oldest first, and the trades' lines. Lines far outside the candles' range are pinned to the edge
 *  (with an arrow) so a distant liquidation price does not flatten the candles. */
export function ChartSvg({ chart }: { chart: TerminalFacts }) {
  const cs = chart.candles;
  const lo = Math.min(...cs.map((c) => c.l));
  const hi = Math.max(...cs.map((c) => c.h));
  const span = Math.max(hi - lo, chart.mid * 0.0005);
  const near = (p: number) => p >= lo - span * 1.5 && p <= hi + span * 1.5;
  const wanted: Array<{ p: number; kind: Line['kind']; label: string }> = [];
  for (const t of chart.trades) {
    wanted.push({
      p: t.entry,
      kind: 'entry',
      label: `${t.side === 'long' ? 'Long' : 'Short'} ${t.lev}× ${price(t.entry)}`,
    });
    wanted.push({ p: t.liq, kind: 'liq', label: `Liq ${price(t.liq)}` });
    if (t.stop != null) wanted.push({ p: t.stop, kind: 'stop', label: `Stop ${price(t.stop)}` });
    if (t.take != null) wanted.push({ p: t.take, kind: 'take', label: `Take ${price(t.take)}` });
  }
  const inRange = wanted.filter((w) => near(w.p)).map((w) => w.p);
  const top = Math.max(hi, ...inRange);
  const bottom = Math.min(lo, ...inRange);
  const pad = (top - bottom || chart.mid * 0.001) * 0.08;
  const max = top + pad;
  const min = bottom - pad;
  const y = (p: number) => PAD_Y + ((max - p) / (max - min)) * (H - PAD_Y * 2);
  const lines: Line[] = wanted.map((w) => {
    const ok = near(w.p);
    return {
      y: ok ? y(w.p) : w.p > max ? PAD_Y : H - PAD_Y,
      kind: w.kind,
      label: ok ? w.label : `${w.p > max ? '↑' : '↓'} ${w.label}`,
      edge: ok ? null : w.p > max ? 'up' : 'down',
    };
  });
  const step = W / Math.max(cs.length, 1);
  const body = Math.max(1.5, step * 0.6);
  const last = cs[cs.length - 1]!;
  const stroke: Record<Line['kind'], string> = {
    entry: 'stroke-paper',
    liq: 'stroke-short',
    stop: 'stroke-short',
    take: 'stroke-long',
  };
  const text: Record<Line['kind'], string> = {
    entry: 'fill-paper',
    liq: 'fill-short',
    stop: 'fill-short',
    take: 'fill-long',
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${chart.sym} chart with ${chart.trades.length} open ${chart.trades.length === 1 ? 'trade' : 'trades'}`}
      className="block h-auto w-full rounded-lg bg-ink-950"
    >
      {cs.map((c, i) => {
        const x = i * step + step / 2;
        const up = c.c >= c.o;
        const col = up ? 'long' : 'short';
        const top = y(Math.max(c.o, c.c));
        const bot = y(Math.min(c.o, c.c));
        return (
          <g key={i} className={up ? 'text-long' : 'text-short'} data-side={col}>
            <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} stroke="currentColor" strokeWidth={1} />
            <rect x={x - body / 2} y={top} width={body} height={Math.max(1, bot - top)} fill="currentColor" />
          </g>
        );
      })}
      {lines.map((l, i) => (
        <g key={i}>
          <line
            x1={0}
            x2={W}
            y1={l.y}
            y2={l.y}
            className={stroke[l.kind]}
            strokeWidth={1}
            strokeDasharray={l.kind === 'entry' ? undefined : '4 3'}
            opacity={l.edge ? 0.55 : 0.9}
          />
          <text x={W - 4} y={l.y - 3} textAnchor="end" fontSize={9} className={text[l.kind]}>
            {l.label}
          </text>
        </g>
      ))}
      <line
        x1={0}
        x2={W}
        y1={y(last.c)}
        y2={y(last.c)}
        className="stroke-ink-500"
        strokeWidth={0.5}
        strokeDasharray="1 3"
      />
      <text x={4} y={Math.max(PAD_Y, y(last.c) - 3)} fontSize={9} className="fill-ink-300">
        {price(chart.mid)}
      </text>
    </svg>
  );
}

function Tile({
  roomId,
  token,
  seat,
  row,
  onAir,
}: {
  roomId: string;
  token: string;
  seat: Seat;
  row?: StandingRow;
  onAir: boolean;
}) {
  const q = useSeatChartQuery(
    { roomId, token, seat: seat.code },
    { pollingInterval: 2_000, skipPollingIfUnfocused: true },
  );
  const chart = q.data;
  return (
    <section
      aria-label={`${seat.name}’s chart`}
      className={cn(
        'flex flex-col gap-2 rounded-card border bg-ink-900 p-3',
        onAir ? 'border-short/70' : 'border-ink-700',
      )}
    >
      <header className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate font-semibold">
          {seat.name}
          {row && <span className="ml-2 text-[13px] font-normal text-ink-300">#{row.rank}</span>}
        </span>
        <span className="flex items-center gap-2 text-[12px] text-ink-300">
          {onAir && <b className="rounded bg-short/20 px-1.5 py-0.5 text-short">ON AIR</b>}
          {chart ? `${chart.sym}-PERP` : seat.code}
        </span>
      </header>
      {q.isLoading ? (
        <Skeleton className="h-[132px] w-full" />
      ) : chart && chart.candles.length >= 2 ? (
        <>
          <ChartSvg chart={chart} />
          <dl className="grid grid-cols-2 gap-2 text-[13px]">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-ink-500">Realised profit</dt>
              <dd className={cn('font-semibold tabular-nums', tone(chart.realized))}>{money(chart.realized)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-ink-500">Unrealised profit</dt>
              <dd className={cn('font-semibold tabular-nums', tone(chart.open))}>{money(chart.open)}</dd>
            </div>
          </dl>
          {chart.trades.length === 0 && <p className="text-[13px] text-ink-300">No open trade.</p>}
        </>
      ) : (
        <p className="py-6 text-center text-[13px] text-ink-300">
          {q.isError ? 'The chart did not load.' : 'The chart appears once this trader’s market has a few prices.'}
        </p>
      )}
    </section>
  );
}

/** One tile per trader. Only a Paper room has charts (a venue room's traders trade on the venue). */
export function TraderCharts({
  roomId,
  token,
  seats,
  rows,
  onAir,
  play,
}: {
  roomId: string;
  token: string;
  seats: Seat[];
  rows: StandingRow[];
  onAir: string | null;
  play: string;
}) {
  if (play !== 'paper')
    return <Notice>Charts are for Paper shows. A venue’s traders trade on the venue itself.</Notice>;
  const traders = seats.filter((s) => !['out', 'left'].includes(s.state ?? ''));
  if (!traders.length) return <Notice>No trader has taken a seat yet.</Notice>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {traders.map((s) => (
        <Tile
          key={s.code}
          roomId={roomId}
          token={token}
          seat={s}
          onAir={onAir === s.code}
          {...(rows.find((r) => r.seat === s.code) ? { row: rows.find((r) => r.seat === s.code)! } : {})}
        />
      ))}
    </div>
  );
}
