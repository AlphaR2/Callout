'use client';
import { useMemo, useState } from 'react';
import { AN, CALLS, pnlCall, recOf, statusTxt } from '../core/calls';
import { edgeCls } from '../core/edge';
import { agoTxt, sgnPct } from '../core/format';
import { RATE, rFmt, rateRank, ratingOf } from '../core/rating';
import { ST } from '../core/state';
import { TRADE, playCall, toggleFollow } from '../core/trade';
import { go, showing } from '../core/ui';
import { useBus, useEvery, useUI } from '../react/hooks';
import { CallEdge } from '../shared/EdgeBits';
import type { Call } from '../types/core';
import { Avatar, PnlPill, SideTag, VTick } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/** The live result of an open call, as a pill. Refreshes once a second while the analyst page is showing. */
function LiveResult({ call, live }: { call: Call; live: boolean }) {
  const [, set] = useState(0);
  useEvery(1000, () => set((x) => x + 1), live);
  const c = CALLS.find((x) => x.id === call.id) || call, v = pnlCall(c);
  return <span className="r" data-p={call.id}><PnlPill v={v}>{sgnPct(v)}</PnlPill></span>;
}

/** The analyst page for analyst `k`, as it stood at `now` (the page is rebuilt each time it is opened). */
function AnalystPage({ k, now, live }: { k: string; now: number; live: boolean }) {
  const A = AN[k], r = recOf(k), open = CALLS.filter((c) => c.a === k && c.status === 'open'), on = ST.follows.has(k);
  const rank = rateRank(k), RT = ratingOf(k);
  return (
    <>
      <button className="backb" id="anBack" onClick={() => go('trade')}><Icon name="back" size={16} />Calls</button>
      <div className="a-head">
        <Avatar analyst={A} cls="l" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>{A.name}<VTick size={18} /></h1>
          <span className="lbl f">{`${rank ? `#${rank} by Rating` : 'Unranked'} · ${RT.days} active days · ${A.fol} following`}</span>
        </div>
        <div className={'rt-badge ' + (RT.ranked ? '' : 'off')}>
          <b>{RT.ranked ? rFmt(RT.r) : '–'}</b>
          <small>{RT.ranked ? 'Rating' : RT.days < RATE.minDays ? `${RT.days}/${RATE.minDays} days` : 'Unranked'}</small>
        </div>
      </div>
      <div className="stats s5">
        <div className="box">
          <b className={(r.ret ?? NaN) >= 0 ? 'up' : 'dn'}>{r.n ? sgnPct(r.ret as number, 1) : '–'}</b>
          <small>Return</small>
        </div>
        <div className="box">
          <b className="dn">{r.n ? '−' + (r.dd as number).toFixed(1) + '%' : '–'}</b>
          <small>Max DD</small>
        </div>
        <div className="box">
          <b>{`${r.right ?? 0}–${r.wrong ?? 0}`}</b>
          <small>Record</small>
          {/* none closed yet: 0–0, not "undefined" (his record leaves them out; docs/CALLOUT.md) */}
        </div>
        <div className="box">
          <b className={RT.avg == null ? '' : edgeCls(Math.round(RT.avg))}>{rFmt(RT.avg)}</b>
          <small>Day Edge</small>
        </div>
        <div className="box">
          <b className="aiC">{`${r.w}–${r.l}`}</b>
          <small>Vs Zuby</small>
        </div>
      </div>
      <button className={'btn ' + (on ? 'quiet' : 'ghost')} id="anFollow" style={{ width: '100%', marginTop: 12 }} onClick={() => toggleFollow(k)}>{on ? 'Following' : 'Follow'}</button>
      <div className="h-sec">Open calls</div>
      {open.length ? open.map((c) => (
        <button className="crow" data-c={c.id} key={c.id} onClick={() => playCall(CALLS.find((x) => x.id === c.id))}>
          <span className="pl"><Icon name="play" size={14} /></span>
          <span className="m"><b>{`${c.pair.s}/USDT `}<SideTag side={c.side} /></b><small>{`${c.tf} · ${agoTxt(now - c.t0)}`}</small></span>
          <LiveResult call={c} live={live} />
        </button>
      )) : <div className="empty">No open calls right now.</div>}
      <div className="h-sec">Past calls · graded</div>
      {r.closed.map((c, i) => {
        const res = c.result as number;
        return (
          <div className="crow" key={i}>
            <span className={'g ' + (res > 0 ? 'ok' : 'no')}><Icon name={res > 0 ? 'check' : 'x'} size={14} /></span>
            <span className="m"><b>{`${c.pair.s} ${c.side}`}</b><small>{statusTxt[c.status]}<CallEdge call={c} />{` · ${c.tf} · ${agoTxt(now - (c.closedAt as number))}`}</small></span>
            <span className="r"><PnlPill v={res}>{sgnPct(res)}</PnlPill></span>
          </div>
        );
      })}
    </>
  );
}

/**
 * The analyst page (`#vAnalyst`): who they are, their rank and Rating badge (or how many active days they still
 * need), return, max drawdown, record, day Edge and record against Zuby, a Follow button, their open calls (tap one
 * to play it on Trade) with live results, and their graded past calls with each one's Edge.
 * Open it with `openAnalyst(key)`; "Calls" goes back to Trade. The page is a snapshot taken when it is opened or
 * refreshed (following or unfollowing refreshes it); only the open calls' results move, once a second.
 * Prototype: `openAnalyst` and `paintAnalyst` in ui1.js. Events: ui, trade.
 */
export function AnalystView() {
  useUI();
  useBus('trade');
  const on = showing('analyst'), k = TRADE.anKey, v = TRADE.anV;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = useMemo(() => Date.now(), [k, v]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  /* with our server, the one profile for everyone in this place (lib/callout/profile.tsx; docs/CALLOUT.md) */
  const page = useMemo(
    () => (k ? SEAMS.profile ? SEAMS.profile.render(k) : <AnalystPage k={k} now={now} live={on} /> : null),
    [k, v, now, on],
  );
  return (
    <section className={'view' + (on ? ' on' : '')} id="vAnalyst">
      <div className="page" id="analystPage">{page}</div>
    </section>
  );
}
