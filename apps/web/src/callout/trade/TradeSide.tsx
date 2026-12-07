'use client';
import { Fragment, useEffect, useState } from 'react';
import { BOUT } from '../core/bouts';
import { CALLS, initials, statusTxt, wordAt } from '../core/calls';
import { agoTxt, sgnPct } from '../core/format';
import { mediaShow } from '../core/media';
import { Player } from '../core/player';
import { rateShort, ratingOf } from '../core/rating';
import { ST } from '../core/state';
import { inlineEnsure, pairName } from '../core/ticket';
import { consensus, readCur, readFull, readList, readNext, readToggle, tradeChart } from '../core/trade';
import { WIDE, showing } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import { EdgeTag } from '../shared/EdgeTag';
import type { Call } from '../types/core';
import type { Pair } from '../types/market';
import { SideTag, VTick } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { AlertButtonWide } from './AlertButton';
import { LevelMeter } from './LevelMeter';
import { OrderTicket } from './OrderTicket';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/** The words of the line being spoken; the ones already said get the class `s`. Events: ptick, player. */
function ReadLine({ call: c, live }: { call: Call; live: boolean }) {
  useBus(...(live ? ['ptick', 'player'] : []));
  const mine = Player.call === c, t = mine ? Player.t : 0;
  const wi = mine && (Player.playing || t > 0) ? wordAt(c, t) : -1, l = wi < 0 ? c.lines[0] : c.lines.find((q) => wi >= q.s && wi < q.e) || c.lines[0];
  return (
    <p className="tm-line" id="tmLine">
      {c.words.slice(l.s, l.e).map((w, j) => <Fragment key={j}>{j ? ' ' : null}<span className={l.s + j <= wi ? 's' : ''}>{w}</span></Fragment>)}
    </p>
  );
}

/** The call inside the read: the video card, the caller's line with the play and next buttons, and the level meter. */
function ReadMemo({ call: c, index, count, live }: { call: Call; index: number; count: number; live: boolean }) {
  const post = !CALLS.includes(c), po = ST.posts.find((x) => x.item === c), tall = !!(po && po.fmt === 'clip');
  const mine = Player.call === c, pl = mine && Player.playing, gi = pl ? 'pause' : mine && Player.ended ? 'replay' : 'play';
  const face = <span className="tm-face">{initials(c.A.name)}</span>, line = <ReadLine call={c} live={live} />;
  return (
    <>
      <div
        className={['tm-vid', tall ? 'portrait' : '', pl ? 'playing' : ''].filter(Boolean).join(' ')}
        id="tmVid"
        onClick={(e) => { if ((e.target as HTMLElement).closest('#tmFull')) return; readToggle(c); }}
      >
        {tall ? <div className="tm-pf">{face}{line}</div> : <>{face}{line}</>}
        <span className="tm-big" id="tmBig">{pl ? null : <Icon name={gi} size={22} />}</span>
        <span className="tm-n">{`${index + 1} of ${count}`}</span>
        <button className="tm-full" id="tmFull" aria-label="Watch full screen" onClick={() => readFull(c)}><Icon name="expand" size={14} /></button>
      </div>
      <div className="tm-h">
        <button className="vp" id="tmPP" onClick={() => readToggle(c)}><Icon name={gi} size={14} /></button>
        <div className="m">
          <b>{c.A.name}{post ? null : <VTick size={12} />}{' '}{post ? <span className="tag you">Studio</span> : <SideTag side={c.side} />}</b>
          <small>
            {post ? `Studio story · ${agoTxt(Date.now() - c.t0)}`
              : <>{`${ratingOf(c.a).ranked ? rateShort(c.a) + ' · ' : ''}${c.tf} call · `}<EdgeTag call={c} id="tmEg" className="egv" /></>}
          </small>
        </div>
        <button className="xb nxt" id="tmNext" aria-label="Next call" onClick={readNext}><Icon name="next" size={16} /></button>
      </div>
      <LevelMeter key={c.id} id="tmEq" call={c} n={40} progress />
    </>
  );
}

/**
 * The callers' lean on the market on the chart (`.ts-cons`): long against short across its open calls, weighted
 * by each caller's record, as two percentages and a bar. Renders nothing when the market has no open call.
 * Prototype: the `rd` part of `paintSide` in ui1.js. Events: tick, trade, calls, callClosed.
 */
/**
 * With our server and no call on this market: Zuby's read in the words of his brain ("I see Bitcoin falling about
 * 0.30 percent over the next 24 candles"), from the forecast on the chart, which is the server's (seeded by candle time,
 * seam 7). Added by the main app: his line pointed at a read "below" that his layout never shows (docs/CALLOUT.md).
 */
function zubyRead(sym: string, name: string): string {
  const K = tradeChart && tradeChart.pair && tradeChart.pair.s === sym ? tradeChart.kr : null;
  if (!K) return `No calls on ${sym} yet. Zuby has no read on it yet.`;
  return `No calls on ${sym} yet. Zuby sees ${name} ${K.chg >= 0 ? 'rising' : 'falling'} about ${Math.abs(K.chg).toFixed(2)} percent over the next 24 candles.`;
}

export function Consensus() {
  useUI();
  useBus('trade', 'calls', 'callClosed', ...(showing('trade') ? ['tick'] : []));
  const C = consensus(ST.pair);
  if (!C) return null;
  const pl = Math.round(C.pL * 100);
  return (
    <div className="ts-cons">
      <div className="ts-cl"><span className="up">{`Long ${pl}%`}</span><small>{`${C.n} call${C.n > 1 ? 's' : ''} · weighted by record`}</small><span className="dn">{`${100 - pl}% Short`}</span></div>
      <div className="ts-bar"><i style={{ width: pl + '%' }} /></div>
    </div>
  );
}

/**
 * The read on this market, on wide layouts (`#tsReadS`): the current call as a video card with the words lighting
 * up as they are spoken, "1 of 4", full screen (opens the reel), the caller with the verified tick and side, their
 * Rating, the call's candle length and Edge, play and Next, the level meter, and the callers' lean under it.
 * The section is tinted by the call's side (`co-long` / `co-short`).
 * Prototype: the read part of `paintSide`, and `paintMemo`, in ui1.js.
 * Events: tick, player, trade, side, pos, calls, callClosed (and ptick for the words and the meter).
 */
export function ReadPanel() {
  useUI();
  const live = showing('trade');
  useBus('trade', 'side', ...(live ? ['tick', 'player', 'pos', 'calls', 'callClosed'] : []));
  const p = ST.pair, L = readList(p), c = readCur(p);
  const [tab, setTab] = useState<'open' | 'settled'>('open');
  const done = settledOn(p);
  const onSettled = tab === 'settled';
  const showSettled = onSettled && done.length > 0;
  return (
    <div className={'ts-sec ts-read' + (!showSettled && c && c.side ? ' co-' + c.side : !showSettled && c ? ' co-post' : '')} id="tsReadS">
      <div className="h-sec ts-rh">
        <span>{`The read on ${p.s}`}</span>
        <button className="ts-all" id="tsAll" onClick={() => mediaShow(p)}>All calls</button>
      </div>
      <div className="ts-tabs" role="tablist" aria-label="Open or settled calls">
        <button role="tab" aria-selected={!onSettled} className={!onSettled ? 'on' : ''} onClick={() => setTab('open')}>
          {`Open${L.length ? ' · ' + L.length : ''}`}
        </button>
        <button role="tab" aria-selected={onSettled} className={onSettled ? 'on' : ''} onClick={() => setTab('settled')}>
          {`Settled${done.length ? ' · ' + done.length : ''}`}
        </button>
      </div>
      {tab === 'settled' && !done.length ? (
        <div className="ts-memo" id="tsMemo"><div className="ts-line mut">{`No call on ${p.s} has settled yet.`}</div></div>
      ) : showSettled ? (
        <div className="ts-memo ts-done" id="tsMemo">
          {done.map((x) => <SettledRow key={x.id} call={x} />)}
        </div>
      ) : (
        <div className="ts-memo" id="tsMemo">
          {c ? <ReadMemo call={c} index={L.indexOf(c)} count={L.length} live={live} /> : <div className="ts-line mut">{SEAMS.zuby ? zubyRead(p.s, p.name) : `No calls on ${p.s} yet. Zuby’s read is below.`}</div>}
        </div>
      )}
      <div id="tsRead">{onSettled ? null : <Consensus />}</div>
    </div>
  );
}

/** the calls on a market that have ended (a target, a stop, an expiry or an early close), the newest first */
export const settledOn = (p: Pair): Call[] =>
  CALLS.filter((x) => x.pair === p && x.status !== 'open').sort((x, y) => (y.closedAt ?? 0) - (x.closedAt ?? 0)).slice(0, 12);

/** One ended call: who, which side, how it ended and what it made, the words; a tap opens it full screen. */
function SettledRow({ call: c }: { call: Call }) {
  const r = c.result ?? 0;
  return (
    <button className="ts-dr" onClick={() => readFull(c)}>
      <span className="a">
        <b>{c.a === 'you' ? 'You' : c.A.name}</b> <SideTag side={c.side} />
        <em className={r >= 0 ? 'up' : 'dn'}>{`${statusTxt[c.status]} ${sgnPct(r)}`}</em>
      </span>
      <small>{`${c.tf} call · ${c.closedAt ? agoTxt(Date.now() - c.closedAt) : ''}${c.stake ? ` · ${c.stake} coins staked` : ''}`}</small>
      <span className="w">{c.words.join(' ')}</span>
    </button>
  );
}

/**
 * The order panel, on wide layouts (`.ts-order`): the heading "New order · BTC/USDT" with the Alert button, the
 * order ticket inline (`#tsTicket`; there is no pop-up on wide layouts), and the note that this is paper money
 * (or, in a bout, that viewers see the trade). After every repaint it asks the ticket to make sure an inline
 * ticket for this market exists (`inlineEnsure`).
 * Prototype: the order part of `paintSide` in ui1.js. Events: tick, pos, bout, trade, side.
 */
export function OrderPanel() {
  useUI();
  useBus('trade', 'side', 'bout', ...(showing('trade') ? ['tick', 'pos'] : []));
  const p = ST.pair;
  useEffect(() => { inlineEnsure(); });
  return (
    <div className="ts-sec ts-order">
      <div className="h-sec ts-oh"><span>{`New order · ${pairName(p)}`}</span><AlertButtonWide /></div>
      <div className="ts-note" id="tsWith" />
      <div className="tk-inline" id="tsTicket"><OrderTicket inline /></div>
      <div className="ts-note">{BOUT.on ? 'Bout account · viewers see this trade' : (SEAMS.market ? 'Paper money · live prices · not advice' : 'Paper money · simulated prices · not advice')}</div>
    </div>
  );
}

/**
 * The right column of the Trade screen on wide layouts (`#tSide`): the read on top, the order panel under it.
 * It stays beside the reel too. On the phone the element is there but empty, and the stylesheet hides it.
 * Prototype: `paintSide` in ui1.js. Events: ui.
 */
export function TradeSide() {
  useUI();
  return (
    <aside className="t-side" id="tSide">
      {WIDE() ? <><ReadPanel /><OrderPanel /></> : null}
    </aside>
  );
}
