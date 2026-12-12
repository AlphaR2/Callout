'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { tick } from '../core/audio';
import { boutAcctTag } from '../core/bouts';
import { Chart, setTickFn } from '../core/chart';
import { KR } from '../core/forecast';
import { sgnPct } from '../core/format';
import { SET, ST } from '../core/state';
import { openTf } from '../core/ticket';
import { TRADE, chartRefit, hideSel, kchipAct, onChartSelect, registerTradeChart, selExplain, selForecast, tradeChart } from '../core/trade';
import { showing, WIDE } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import { Icon } from '../ui/Icon';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/**
 * Zuby's chip on the chart (`#kchip`): "Zuby is reading", then what it sees and how often it has been right, with
 * a Fade button that opens a ticket against the forecast; or "Zuby is off · Turn on". V10's stylesheet hides the
 * chip (Zuby stays passive on Trade, its forecast is drawn on the chart), but it is rendered and its buttons work.
 * Prototype: the `#kchip` part of `paintTrade` in ui1.js and the `#kchip` click handler. Events: tick, trade, set.
 */
export function ZubyChip() {
  useUI();
  useBus('trade', 'set', ...(showing('trade') ? ['tick'] : []));
  const ch = tradeChart, K = ch ? ch.kr : null, r = KR.record();
  return (
    <div className="kchip" id="kchip">
      {!SET.kronos ? <button className="chip ai" data-a="on" onClick={() => kchipAct('on')}>Zuby is off · Turn on</button>
        : !K || (ch && ch.scan) ? <span className="chip ai">Zuby is reading</span>
          : (
            <>
              <button className="chip ai" data-a="rec" onClick={() => kchipAct('rec')}><Icon name="agent" size={12} />{`Sees ${K.chg >= 0 ? '▲' : '▼'}${Math.abs(K.chg).toFixed(2)}% · ${r.pct}% right`}</button>
              <button className="fade" data-a="fade" onClick={() => kchipAct('fade')}>Fade</button>
            </>
          )}
    </div>
  );
}

/**
 * The controls in the chart's top corner (`.t-cc`): the account tag (`#tAcct`: "Paper", or "Bout · $10K" while you
 * are seated in a bout) and the candle-length button (`#tfBtn`), which opens the candle length sheet.
 * Prototype: the `.t-cc` block of shell.html, the `#tfBtn` part of `paintTradeHead` in ui1.js and the `ac` part of
 * `boutPaint` in bout.js. Events: trade, bout.
 */
export function ChartControls() {
  useBus('trade', 'bout');
  const tag = boutAcctTag();
  return (
    <div className="t-cc">
      <span className={tag.className} id="tAcct">{tag.text}</span>
      <button className="pillb mono" id="tfBtn" aria-label="Candle length" onClick={() => openTf()}><b>{ST.tf}</b><Icon name="chev" size={12} /></button>
    </div>
  );
}

/**
 * "Back to live" (`#jump`): shows once the chart is scrolled back by three candles or more, and glides back to the
 * newest candle. The arrow follows the chart's orientation.
 * Prototype: the `#jump` part of `paintTrade` in ui1.js and its click handler. Events: tick, trade.
 */
export function JumpToLive() {
  useUI();
  useBus('trade', ...(showing('trade') ? ['tick'] : []));
  const ch = tradeChart;
  return (
    <button className="jump" id="jump" hidden={!ch || ch.scroll < ch.row * 3} onClick={() => { if (tradeChart) tradeChart.goLive(); }}>
      {ch ? (ch.horiz ? 'Back to live →' : '↑ Back to live') : 'Back to live'}
    </button>
  );
}

/**
 * The selection bar (`#selbar`), shown after you select candles by double-tap and drag: how many candles and
 * the move across them, a close button, "Ask Zuby" (Zuby explains those candles in its panel and keeps them
 * highlighted) and "Forecast from here" (Zuby's forecast from the end of the selection; a backtest when that is
 * in the past).
 * Prototype: `tradeChart.onSelect` and `hideSel` in ui1.js. Events: trade.
 */
export function SelectionBar() {
  useBus('trade');
  const s = TRADE.sel;
  if (!s) return <div className="selbar" id="selbar" hidden />;
  return (
    <div className="selbar" id="selbar">
      <div className="r">
        <span className="t">{`${s.b - s.a + 1} candles · `}<span className={s.ch >= 0 ? 'up' : 'dn'}>{sgnPct(s.ch)}</span></span>
        <span className="sp" />
        <button className="xb" id="selX" onClick={hideSel}><Icon name="x" size={14} /></button>
      </div>
      <div className="r">
        <button className="btn sm ai" id="selEx" style={{ flex: 1 }} onClick={selExplain}>Ask Zuby</button>
        <button className="btn sm ghost" id="selFc" style={{ flex: 1 }} onClick={selForecast}>Forecast from here</button>
      </div>
    </div>
  );
}

/**
 * With our server (added by the main app; his market never waits): a quiet state over the chart while its history
 * loads, and while a market has too little history to read (one the history sources do not cover). Ready: nothing.
 * Events: trade (the market or candle length changed, or the history arrived).
 */
function ChartState() {
  useBus('trade');
  const st = SEAMS.chartState ? SEAMS.chartState(ST.pair.s, ST.tf) : null;
  if (!st || (st !== 'loading' && !WIDE())) return null; /* on a phone the note over a short chart only crowds it */
  return (
    <div className={'co-chart-state ' + st} role="status">
      {st === 'loading' ? (
        <>
          <span className="co-bars" aria-hidden>
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>{`Loading ${ST.pair.s} · ${ST.tf}`}</span>
        </>
      ) : (
        <span>{`Little history on ${ST.pair.s} yet. It builds as the market trades.`}</span>
      )}
    </div>
  );
}

/**
 * The price chart and everything that floats on it (`.t-chart`): the canvas (`#tCanvas`) with candles, volume,
 * your fills, entry / take / stop levels, the reticle with its candle card and Zuby's quiet forecast; Zuby's chip;
 * the chart controls; "Back to live"; and the selection bar. Drag to scroll, pinch or ctrl-wheel to zoom, tap a
 * candle to pin it, double-tap and drag to select candles.
 * The chart object is created when the canvas mounts and handed to core/trade (`registerTradeChart`), which puts
 * the market on it; it is destroyed when the canvas unmounts.
 * Prototype: the `.t-chart` block of shell.html and `tradeChart = new Chart($('#tCanvas'), ...)` in ui1.js.
 * Events: ui (a change of layout refits the chart); the parts listen for the rest.
 */
export function TradeChart() {
  const ui = useUI();
  const ref = useRef<HTMLCanvasElement>(null);
  const laid = useRef('');
  /* after the layout changes size class the canvas has a new size: fit the chart to it */
  useLayoutEffect(() => {
    if (laid.current && laid.current !== ui.mode) chartRefit();
    laid.current = ui.mode;
  }, [ui.mode]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const chart = new Chart(cv, { interactive: true, select: true, track: true, gutL: 30, gutR: 24, axis: 20, row: 10 });
    chart.onSelect = onChartSelect;
    setTickFn(tick);
    registerTradeChart(chart);
    return () => { chart.destroy(); registerTradeChart(null); };
  }, []);
  return (
    <div className="t-chart">
      <canvas id="tCanvas" ref={ref} />
      <ChartState />
      <ZubyChip />
      <ChartControls />
      <JumpToLive />
      <SelectionBar />
    </div>
  );
}
