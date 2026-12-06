'use client';
import { CHAT, pf, prob, spark, stake } from '../../core/predictions';
import { useBus, useEvery } from '../../react/hooks';
import { SEAMS } from '../../seams';
import type { Market, ServerMarket } from '../../types/predictions';
import { useState } from 'react';

/** main app: a server question's time left, as `4:05` or `1h 20m` */
const left = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}:${String(s % 60).padStart(2, '0')}`;
};
const hhmm = (t: number): string => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** main app: where a server question stands, under its buttons */
const stateLine = (p: ServerMarket, now: number): string =>
  p.state === 'open' ? `Closes in ${left(p.closesAt - now)} · ${p.rule}`
    : p.state === 'held' ? 'On hold: the round’s clock is stopped'
      : p.state === 'closed' ? `Closed · settles at ${hhmm(p.settlesAt)}`
        : p.state === 'void' ? `Void${p.voidWhy ? ` · ${p.voidWhy}` : ''} · stakes returned` : p.rule;

export interface PredictionCardProps {
  /** The prediction to show. The card reads it live: the odds, the chart and your stake follow the `chat` event. */
  market: Market;
}
/**
 * One prediction as a card: a yes / no question on the show, who asked, the coins in, the YES share over time,
 * the YES and NO buttons with their percentages, your stake and what it pays, and the result once it settled.
 * Tapping YES or NO stakes the amount chosen in the chat header (`CHAT.stk`) on that side.
 * Shows in the pinned predictions at the top of the Live chat (`PredictionsRail`).
 * Prototype: `cardHTML(m)`, `spark(m)`, `paintCards()` and the `.mcard` wrapper from `railSync()`. Events: chat, bout.
 */
export function PredictionCard({ market: m }: PredictionCardProps) {
  useBus('chat', 'bout');
  /* main app: a server question counts down to its close */
  const [now, setNow] = useState(() => Date.now());
  useEvery(1000, () => setNow(Date.now()), !!m.pm && m.status === 'open');
  const P = m.pm;
  /* a server question: `yes` is the YES price in cents; it pays a coin a winning share; trading only while `open` */
  const p = prob(m), Y = Math.round(p * 100), open = m.status === 'open', mine = m.mine, pool = P ? P.vol : m.yes + m.no,
    win = mine ? (mine.side === 'yes' ? m.yes : m.no) : 0, est = mine ? (P ? Math.floor(mine.shares ?? 0) : Math.round(mine.amt / win * pool)) : 0, s = spark(m),
    trading = open && (!P || P.state === 'open');
  return (
    <div className="mcard" data-m={m.id}>
      <div className="mq">
        <span className={'tag ' + (open ? 'q' : m.status === 'yes' ? 'long' : 'short')}>{open ? 'Prediction' : m.status === 'void' ? 'Void' : 'Settled ' + m.status.toUpperCase()}</span>
        <span className="by">{m.by ? '@' + m.by : ''}</span>
        <span className="pool">{pf(pool)} coins in</span>
      </div>
      <b className="mt">{m.q}</b>
      <div className="mrow">
        <span className="yes">YES <b>{Y}%</b></span>
        <svg viewBox={`0 0 ${s.w} ${s.h}`} preserveAspectRatio="none" className="mspark">
          <line x1="0" x2={s.w} y1={s.mid} y2={s.mid} stroke="#2A2D33" strokeDasharray="3 4" />
          <polygon points={s.area} fill={s.col} fillOpacity=".1" />
          <polyline points={s.pts} fill="none" stroke={s.col} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
          <circle cx={s.cx} cy={s.cy} r="3" fill={s.col} />
        </svg>
        <span className="no">NO <b>{100 - Y}%</b></span>
      </div>
      {trading ? (
        <div className="mbt">
          <button className={'btn sm mY' + (mine && mine.side === 'no' ? ' dim' : '')} data-s="yes" onClick={() => stake(m, 'yes', CHAT.stk)}>{`Yes ${Y}%`}</button>
          <button className={'btn sm mN' + (mine && mine.side === 'yes' ? ' dim' : '')} data-s="no" onClick={() => stake(m, 'no', CHAT.stk)}>{`No ${100 - Y}%`}</button>
          {P && mine && (mine.shares ?? 0) > 0 ? <button className="btn sm ghost" data-s="sell" onClick={() => SEAMS.predict?.sell(m)}>{mine.value != null ? `Sell · ${pf(mine.value)}` : 'Sell'}</button> : null}
        </div>
      ) : null}
      {mine && (!P || (mine.shares ?? 0) > 0 || !open) ? (
        <div className="mme">You: <b className={mine.side === 'yes' ? 'up' : 'dn'}>{mine.side.toUpperCase()}</b>{` · ${pf(mine.amt)} coins · ${open ? `pays ${P ? '' : 'about '}${pf(est)} if right` : mine.paid ? `paid ${pf(mine.paid)}` : 'missed'}`}</div>
      ) : null}
      {P ? (
        <div className="mme mut">{stateLine(P, now)}</div>
      ) : !mine && open ? (
        <div className="mme mut">Closes at the bell · settles from the show&apos;s numbers</div>
      ) : null}
    </div>
  );
}
