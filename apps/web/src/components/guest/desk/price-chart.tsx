'use client';
// The price chart: 5-second candles from the live market (the same chart library as V7's terminal). Colours come from
// the design tokens, read at runtime, since the canvas cannot read CSS variables itself.
import { createChart, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import type { Candle, Position } from '@earnduel/contract';

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function PriceChart({
  candles,
  position,
  label,
}: {
  candles: Candle[];
  position: Position | null;
  label: string;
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
  }, [candles]);

  /* the open position's entry, stop and take, drawn on the chart */
  useEffect(() => {
    const s = series.current;
    if (!s) return;
    for (const l of lines.current) s.removePriceLine(l);
    lines.current = [];
    if (!position) return;
    const long = position.side === 'long';
    lines.current.push(
      s.createPriceLine({
        price: position.entry,
        color: token('--ed-brand-volt'),
        lineWidth: 1,
        lineStyle: 0,
        axisLabelVisible: true,
        title: `${long ? 'LONG' : 'SHORT'} ${position.entry}`,
      }),
    );
    if (position.stop)
      lines.current.push(
        s.createPriceLine({
          price: position.stop,
          color: token('--ed-market-short'),
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'STOP',
        }),
      );
    if (position.take)
      lines.current.push(
        s.createPriceLine({
          price: position.take,
          color: token('--ed-market-long'),
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: 'TAKE',
        }),
      );
  }, [position]);

  return <div ref={box} role="img" aria-label={label} className="h-full min-h-[260px] w-full" />;
}
