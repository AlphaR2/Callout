'use client';
import { EDGE, edgeCls, edgeFmt, edgeSum } from '../core/edge';
import { agoTxt } from '../core/format';
import { RATE, rFmt, rateRank, rateWhy, ratingOf } from '../core/rating';
import { openBoards } from '../core/season';
import { useBus } from '../react/hooks';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';

/** The inside of the Rating sheet. Only mounted while the sheet is open. */
function RatingBody() {
  useBus('closed', 'callClosed', 'bout');
  const s = edgeSum(), L = EDGE.log, R = ratingOf('you'), f = Math.min(R.days, RATE.minDays) / RATE.minDays * 100, rk = rateRank('you');
  return (
    <>
      <SheetHead title="Your Rating" sub="Skill, counted in days · last 180 days" />
      <div className="eg-top">
        <div className={'eg-big ' + (R.ranked ? 'up' : 'off')}>{R.ranked ? rFmt(R.r) : 'Unranked'}</div>
        <div className="eg-side">
          <span>{R.ranked && rk ? <><b>#{rk}</b> on the Skill board</> : rateWhy(R)}</span>
          <button className="btn sm ghost" id="egBoards" onClick={() => openBoards('skill')}>See the boards</button>
        </div>
      </div>
      {R.ranked ? null : (
        <>
          <div className="rt-prog"><i style={{ width: f + '%' }} />{Array.from({ length: RATE.minDays - 1 }, (_, i) => <em key={i} style={{ left: (i + 1) * 10 + '%' }} />)}</div>
          <div className="rt-pl"><span>{R.days} of {RATE.minDays} active days</span><span>Rating {rFmt(R.r)}</span></div>
        </>
      )}
      <div className="rt-eq">
        <div><small>Average day Edge</small><b className={R.avg == null ? '' : edgeCls(Math.round(R.avg))}>{rFmt(R.avg)}</b></div>
        <i>−</i>
        <div><small>2 × luck’s margin</small><b>{R.margin == null ? '–' : (2 * R.margin).toFixed(1)}</b></div>
        <i>=</i>
        <div><small>Rating</small><b className={R.r == null ? '' : R.r > 0 ? 'up' : 'dn'}>{rFmt(R.r)}</b></div>
      </div>
      <ul className="eg-how">
        <li>Every call, trade with a stop and a take, and bout settles into an Edge. A guess averages zero.</li>
        <li>Each day becomes one day Edge, from your first {EDGE.cap} calls and first {EDGE.cap} bouts. Forty calls in a day still count as one day.</li>
        <li>Luck’s margin is how far luck alone could have moved your average. It shrinks as days add up, so the Rating rises with proof, not with one lucky call.</li>
        <li>Ranked at {RATE.minDays} active days with a Rating above zero. Days older than 180 drop off.</li>
      </ul>
      <div className="eg-fig">
        <div className="eg-bar"><i className="l" /><i className="w" /><em /></div>
        <div className="eg-lab"><span className="dn">Stop<b>−35</b></span><span className="mid">Entry<b>0</b></span><span className="up">Take<b>+65</b></span></div>
      </div>
      <div className="eg-side rt-today"><span>Calls today <b>{s.calls} of {EDGE.cap}</b></span><span>Bouts today <b>{s.bouts} of {EDGE.cap}</b></span></div>
      <div className="h-sec">Settled</div>
      {L.length ? L.map((x, i) => (
        <div className="crow" key={i}>
          <span className={'g ' + (x.edge > 0 ? 'ok' : x.edge < 0 ? 'no' : '')}><Icon name={x.k === 'bout' ? 'trophy' : x.edge > 0 ? 'check' : 'x'} size={14} /></span>
          <span className="m"><b>{x.title}</b><small>{x.sub} · {agoTxt(Date.now() - x.t)}{x.scored ? '' : ' · practice'}</small></span>
          <span className={'r eg-v ' + edgeCls(x.edge)}>{edgeFmt(x.edge)}</span>
        </div>
      )) : <div className="empty">Nothing settled yet. Open a trade with a stop and a take, or play a bout.</div>}
    </>
  );
}

/**
 * The Rating sheet (`#shEdge`): your Rating or `Unranked` with what is still missing, the progress to ten active
 * days, the sum behind the number (average day Edge − 2 × luck's margin), how it works, how many of today's
 * calls and bouts are used, and everything that has settled. "See the boards" opens the Skill board.
 * Open it with `openEdge()` from core/rating.
 * Prototype: `edgeSheetHTML()`, `openEdge()`, `edgeBind()`, `edgeSheetPaint()` in edge.js. Events: closed, callClosed, bout.
 */
export function RatingSheet() {
  return <Sheet id="shEdge"><RatingBody /></Sheet>;
}
