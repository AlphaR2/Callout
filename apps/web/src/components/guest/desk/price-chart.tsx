'use client';
// The price chart: 5-second candles from the live market (the same chart library as V7's terminal). Colours come from
// the design tokens, read at runtime, since the canvas cannot read CSS variables itself.
import { createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import type { Candle, Trade } from '@earnduel/contract';

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function PriceChart({ candles, trades, label }: { candles: Candle[]; trades: Trade[]; label: string }) {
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
      timeScale: { borderColor: token('--ed-ink-700'), timeVisible: true, secondsVisible: true },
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
  }, []);

  const fitted = useRef(false);
  useEffect(() => {
    series.current?.setData(
      candles.map((k) => ({
        time: Math.floor(k.t / 1000) as UTCTimestamp,
        open: k.o,
        high: k.h,
        low: k.l,
        close: k.c,
      })),
    );
    /* the first candles of a market frame the chart (its price range and time span are not the last market's) */
    if (candles.length && !fitted.current) {
      chart.current?.timeScale().fitContent();
      fitted.current = true;
    }
  }, [candles]);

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
  }, [trades]);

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
