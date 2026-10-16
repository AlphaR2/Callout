'use client';
// The price chart: 5-second candles from the live market (the same chart library as V7's terminal). Colours come from
// the design tokens, read at runtime, since the canvas cannot read CSS variables itself.
import { createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import type { Candle, Trade } from '@earnduel/contract';
import { chartBars } from './candles';
import type { TimeframeId } from './market-bar';

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function PriceChart({
  candles,
  trades,
  label,
  tf,
}: {
  candles: Candle[];
  trades: Trade[];
  label: string;
  tf: TimeframeId;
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
      grid: { vertLines: { color: token('--ed-ink-800') }, horzLines: { color: token('--ed-ink-800') } },
      rightPriceScale: { borderColor: token('--ed-ink-700') },
      timeScale: {
        borderColor: token('--ed-ink-700'),
        timeVisible: true,
        secondsVisible: tf === '5s' || tf === '15s',
      },
      crosshair: { mode: 0 },
    });
    series.current = c.addCandlestickSeries({
      upColor: token('--ed-market-long'),
      downColor: token('--ed-market-short'),
      borderUpColor: token('--ed-market-long'),
      borderDownColor: token('--ed-market-short'),
      wickUpColor: token('--ed-market-long'),
      wickDownColor: token('--ed-market-short'),
    });
    chart.current = c;
    return () => {
      c.remove();
      chart.current = null;
      series.current = null;
    };
  }, [tf]);

  const framed = useRef<TimeframeId | null>(null);
  useEffect(() => {
    const s = series.current;
    const c = chart.current;
    if (!s || !c) return;
    const data = chartBars(candles);
    s.setData(data.map((k) => ({ ...k, time: k.time as UTCTimestamp })));
    /* frame once per timeframe, after layout: a readable bar and the latest bars in view. Fitting the whole history
       once, on the first few 5 s candles, left the 1 m and 5 m bars outside the visible range. */
    if (!data.length || framed.current === tf) return;
    framed.current = tf;
    const spacing = data.length < 24 ? 14 : 8;
    requestAnimationFrame(() => {
      const live = chart.current;
      if (!live) return;
      live.timeScale().applyOptions({ barSpacing: spacing, rightOffset: 4 });
      live.timeScale().scrollToRealTime();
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
      {!candles.length && (
        <span className="ed-label-mono pointer-events-none absolute inset-0 grid place-items-center text-ink-500">
          Waiting for this market’s prices…
        </span>
      )}
    </div>
  );
}
