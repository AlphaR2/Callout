import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TerminalFacts } from '@earnduel/contract';
import { describe, expect, it } from 'vitest';
import { ChartSvg } from '@/components/host/producer/trader-charts';

const candles = Array.from({ length: 12 }, (_, i) => {
  const o = 100 + Math.sin(i) * 0.4;
  return { o, h: o + 0.5, l: o - 0.5, c: o + (i % 2 ? -0.2 : 0.3) };
});
const facts = (trades: TerminalFacts['trades']): TerminalFacts => ({
  sym: 'SOL',
  mid: 100.3,
  candles,
  trades,
  fills: [],
  realized: 0,
  open: 0,
  used: 0,
  available: 0,
  drawdownPct: 0,
  lockPct: 25,
});
const draw = (c: TerminalFacts) => renderToStaticMarkup(createElement(ChartSvg, { chart: c }));

describe("a trader's chart in the console", () => {
  it('draws a candle per bar and the trade as entry, stop and take-profit lines', () => {
    const svg = draw(facts([{ side: 'long', entry: 100.1, lev: 5, liq: 99.5, stop: 99.7, take: 100.9, pnl: 1 }]));
    expect((svg.match(/data-side=/g) ?? []).length).toBe(12);
    expect(svg).toContain('Long 5× 100.1');
    expect(svg).toContain('Stop 99.7');
    expect(svg).toContain('Take 100.9');
    expect(svg).toContain('Liq 99.5');
    expect(svg).not.toContain('↑');
    expect(svg).not.toContain('↓');
  });
  it('pins a far liquidation price to the edge with an arrow, instead of squashing the candles', () => {
    const svg = draw(facts([{ side: 'long', entry: 100.1, lev: 50, liq: 60, stop: null, take: null, pnl: 1 }]));
    expect(svg).toContain('↓ Liq 60');
    expect(svg).not.toMatch(/NaN|Infinity/);
  });
  it('draws without trades (a trader who has not traded)', () => {
    const svg = draw(facts([]));
    expect(svg).not.toMatch(/NaN|Infinity/);
    expect((svg.match(/data-side=/g) ?? []).length).toBe(12);
  });
});
