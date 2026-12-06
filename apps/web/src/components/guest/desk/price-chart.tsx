'use client';
// The price chart: candles from the live market (the same chart library as V7's terminal). Colours come from the design
// tokens, read at runtime, since the canvas cannot read CSS variables itself. Until the market's first candles are in,
// a skeleton holds the place (no empty chart that jumps once they come).
import { createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { C } from '@/callout/core/format';
import { priceDecimals } from '@/lib/format';
import type { Candle, Trade } from '@earnduel/contract';
import { chartBars, isBar } from './candles';
import { TIMEFRAMES, type TimeframeId } from './market-bar';

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function PriceChart({
  candles,
  trades,
  label,
  tf,
  note,
}: {
  candles: Candle[];
  trades: Trade[];
  label: string;
  tf: TimeframeId;
  /** a line over the chart's corner (where its candles start) */
  note?: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const lines = useRef<Array<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>>>([]);

  useEffect(() => {
    if (!box.current) return;
    const c = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { color: token('--ed-ink-950') },
        textColor: token('--ed-ink-300'),
        fontFamily: token('--ed-font-mono'),
      },
      /* the terminal's candle chart: a barely-there grid */
      grid: { vertLines: { color: 'rgba(255,255,255,.035)' }, horzLines: { color: 'rgba(255,255,255,.035)' } },
      rightPriceScale: { borderColor: token('--ed-ink-700') },
      timeScale: {
        borderColor: token('--ed-ink-700'),
        timeVisible: true,
        secondsVisible: tf === '5s' || tf === '15s',
        /* zooming out stops while a candle still reads as a candle (the library's own floor is half a pixel, which
           thinned the bars to hairlines); a longer timeframe shows more time. The newest bar stays in view. */
        minBarSpacing: 4,
        rightBarStaysOnScroll: true,
      },
      crosshair: { mode: 0 },
    });
    series.current = c.addCandlestickSeries({
      /* the terminal's candles (/trade): solid bodies, no outline, one-pixel wicks, the same two colours */
      upColor: C.up,
      downColor: C.dn,
      borderVisible: false,
      wickUpColor: C.up,
      wickDownColor: C.dn,
    });
    chart.current = c;
    return () => {
      c.remove();
      chart.current = null;
      series.current = null;
    };
  }, [tf]);

  /* framed once per timeframe, and once more when a short session becomes a long history: the newest bars at the right
     at a readable width. A short session sits at the right with room to its left (it grows leftwards as it fills);
     a long one cannot be scrolled past its first bar. */
  const framed = useRef<string | null>(null);
  /* the decimals the series was given, per timeframe (a new timeframe is a new chart, which starts at two) */
  const decimals = useRef<string | null>(null);
  useEffect(() => {
    const s = series.current;
    const c = chart.current;
    if (!s || !c) return;
    /* 1 m and 5 m include the recorded history, which has holes where nothing was recorded: those are drawn as holes */
    const data = chartBars(candles, tf === '1m' || tf === '5m' ? TIMEFRAMES.find((x) => x.id === tf)!.ms : undefined);
    /* the axis and the price tag in the same decimals as the price over the chart (0.4485, not 0.45) */
    const last = data.filter(isBar).at(-1)?.close;
    if (last) {
      const precision = priceDecimals(last);
      if (`${tf}:${precision}` !== decimals.current) {
        decimals.current = `${tf}:${precision}`;
        s.applyOptions({ priceFormat: { type: 'price', precision, minMove: 10 ** -precision } });
      }
    }
    s.setData(data.map((k) => ({ ...k, time: k.time as UTCTimestamp })));
    const long = data.length >= 90;
    const key = `${tf}:${long ? 'long' : 'short'}`;
    if (!data.length || framed.current === key) return;
    framed.current = key;
    requestAnimationFrame(() => {
      const live = chart.current;
      if (!live) return;
      const ts = live.timeScale();
      /* a history too short to fill the width at a readable bar width is spread across it: pinned to its first bar at
         that width, it filled only the left part and left the right side empty */
      const width = box.current?.clientWidth ?? 0;
      if (long && width && (data.length + 6) * 9 < width) {
        ts.applyOptions({ rightOffset: 6, fixLeftEdge: true });
        ts.fitContent();
        return;
      }
      ts.applyOptions({ barSpacing: 9, rightOffset: 6, fixLeftEdge: long });
      ts.scrollToRealTime();
    });
  }, [candles, tf]);

  /* each open trade's entry, stop, take and liquidation price, drawn on the chart */
  useEffect(() => {
    const s = series.current;
    if (!s) return;
    for (const l of lines.current) s.removePriceLine(l);
    lines.current = [];
    const line = (price: number, color: string, lineStyle: number, title: string) =>
      lines.current.push(s.createPriceLine({ price, color, lineWidth: 1, lineStyle, axisLabelVisible: true, title }));
    for (const t of trades) {
      line(t.entry, token('--ed-brand-volt'), 0, `${t.side === 'long' ? 'LONG' : 'SHORT'} ${t.lev}×`);
      if (t.stop) line(t.stop, token('--ed-market-short'), 2, 'STOP');
      if (t.take) line(t.take, token('--ed-market-long'), 2, 'TAKE');
      line(t.liq, token('--ed-event-amber'), 3, 'LIQ');
    }
  }, [trades, tf]);

  return (
    <div className="relative size-full">
      <div ref={box} role="img" aria-label={label} className="h-full min-h-[260px] w-full" />
      {!candles.length ? (
        <Skeleton className="absolute inset-0 rounded-none" />
      ) : (
        note && (
          <span className="ed-label-mono pointer-events-none absolute top-2 left-3 text-[11px] text-ink-500">
            {note}
          </span>
        )
      )}
    </div>
  );
}

/* ---------------- the chart's height: the trader drags it up and down ---------------- */
const CHART_KEY = 'earnduel.chartHeight';
const CHART_MIN = 240;
const CHART_MAX = 900;
const CHART_DEFAULT = 420;
const clampHeight = (n: number) => Math.round(Math.min(CHART_MAX, Math.max(CHART_MIN, n)));

export interface ChartHeight {
  height: number;
  set(n: number): void;
}

/* the chosen height, kept in this browser (a per-viewer convenience: it comes back empty in a private window), as a
   tiny store so the server's render and the first client render agree */
let heightFallback = CHART_DEFAULT;
const heightListeners = new Set<() => void>();
const onHeight = (fn: () => void) => {
  heightListeners.add(fn);
  return () => void heightListeners.delete(fn);
};
const savedHeight = () => {
  try {
    const v = Number(localStorage.getItem(CHART_KEY));
    return v ? clampHeight(v) : heightFallback;
  } catch {
    return heightFallback;
  }
};
const saveHeight = (n: number) => {
  heightFallback = clampHeight(n);
  try {
    localStorage.setItem(CHART_KEY, String(heightFallback));
  } catch {
    /* storage blocked: the height lasts until the page closes */
  }
  heightListeners.forEach((fn) => fn());
};

/** The chart's height, and a way to change it. */
export function useChartHeight(): ChartHeight {
  const height = useSyncExternalStore(onHeight, savedHeight, () => CHART_DEFAULT);
  return { height, set: saveHeight };
}

/** The bar under the chart: drag it (mouse or touch) to make the chart taller or shorter; arrow keys move it too. */
export function ChartHandle({ h }: { h: ChartHeight }) {
  const drag = useRef<{ y: number; from: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Chart height: drag, or use the arrow keys"
      aria-valuemin={CHART_MIN}
      aria-valuemax={CHART_MAX}
      aria-valuenow={h.height}
      tabIndex={0}
      className="group flex h-4 cursor-row-resize touch-none items-center justify-center rounded-b-card border border-t-0 border-ink-700 bg-ink-900 outline-none hover:bg-ink-800 focus-visible:ring-2 focus-visible:ring-signal"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, from: h.height };
      }}
      onPointerMove={(e) => {
        if (drag.current) h.set(drag.current.from + e.clientY - drag.current.y);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => h.set(CHART_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') h.set(h.height + 40);
        else if (e.key === 'ArrowUp') h.set(h.height - 40);
        else return;
        e.preventDefault();
      }}
    >
      <span aria-hidden className="h-1 w-10 rounded-full bg-ink-500 group-hover:bg-ink-300" />
    </div>
  );
}
