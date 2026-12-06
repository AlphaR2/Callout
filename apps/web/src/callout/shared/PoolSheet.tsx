'use client';
import { statusTxt } from '../core/calls';
import { POOL_UI, WAL, callStart, cf, poolBet, poolEst, poolOf, setPoolAmt } from '../core/coins';
import { callEdge, callLine, edgeFmt, edgeOdds } from '../core/edge';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import type { Call } from '../types/core';
import { SEAMS } from '../seams';
import { Sheet, SheetHead } from '../ui/Sheet';

/** The amounts a bet can be. */
const AMOUNTS = [100, 250, 500, 1000];

/** The sheet for one call. */
function PoolFor({ c }: { c: Call }) {
  const PAMT = POOL_UI.amt, P = poolOf(c), L = callLine(c), o = edgeOdds(L), own = c.a === 'you', open = c.status === 'open', tot = P.back + P.fade, bk = Math.round(P.back / tot * 100), e = callEdge(c);
  return (
    <>
      <SheetHead title={own ? 'Your call' : 'Back or fade'} sub={`${own ? 'You' : c.A.name} · ${c.side} ${c.pair.s} · ${open ? 'Edge now ' + edgeFmt(e) : statusTxt[c.status] + ' · Edge ' + edgeFmt(e)}`} />
      <div className="pl-odds"><span className="dn">Stop<b>{edgeFmt(o.lose)}</b></span><span>Starts at<b>{Math.round(o.start)} of 100</b></span><span className="up">Take<b>{edgeFmt(o.win)}</b></span></div>
      {own ? (
        <>
          <p className="pl-txt">{c.stake ? <>You staked <b>{cf(c.stake)}</b>. The take pays <b>{cf(c.stake * 100 / callStart(c))}</b>, the stop pays nothing, and anything between pays pro rata.</> : 'You did not stake on this call.'} You cannot back or fade your own call.</p>
          {/* main app: your open call as a question people trade, in USDC and in coins */}
          {SEAMS.calls?.canMakeMarket?.(c) ? (
            <div className="btns"><button className="btn ghost pl-mk" onClick={() => SEAMS.calls?.makeMarket?.(c)}>Make it a market<small>a yes-or-no question on your call, in USDC and coins</small></button></div>
          ) : null}
        </>
      ) : (
        <>
          <div className="pl-bar"><i style={{ width: bk + '%' }} /></div>
          <div className="pl-lab"><span className="up">Back {bk}%<small>{cf(P.back)}</small></span><span>{cf(tot)} coins in the pool</span><span className="dn">Fade {100 - bk}%<small>{cf(P.fade)}</small></span></div>
          {P.mine ? <div className="pl-me">You: <b className={P.mine.side === 'back' ? 'up' : 'dn'}>{P.mine.side}</b> {cf(P.mine.amt)}{P.done ? ` · paid ${cf(P.paid as number)}` : ''}</div> : null}
          {open ? (
            <>
              <div className="seg pl-amt">{AMOUNTS.map((v) => <button key={v} className={v === PAMT ? 'on' : ''} data-pa={v} onClick={() => setPoolAmt(v)}>{cf(v)}</button>)}</div>
              <div className="btns">
                <button className="btn pl-b" data-ps="back" disabled={!!(P.mine && P.mine.side === 'fade')} onClick={() => poolBet(c, 'back', POOL_UI.amt)}>Back<small>about {cf(poolEst(c, 'back', PAMT))} if the take hits</small></button>
                <button className="btn ghost pl-f" data-ps="fade" disabled={!!(P.mine && P.mine.side === 'back')} onClick={() => poolBet(c, 'fade', POOL_UI.amt)}>Fade<small>about {cf(poolEst(c, 'fade', PAMT))} if stopped</small></button>
              </div>
            </>
          ) : null}
          <p className="pl-txt">Settles where the price ends on the line from stop to take, so a call closed halfway pays both sides. The house seeds the pool at the call's own odds. Up to {cf(WAL.poolCap)} a person. 3% of winnings burn.</p>
        </>
      )}
      <div className="pl-bal">Balance <b>{cf(ST.pts)}</b> coins</div>
    </>
  );
}

/** The inside of the back / fade sheet. Only mounted while the sheet is open. */
function PoolBody() {
  useBus('pool', 'coins', 'callClosed');
  const c = POOL_UI.call;
  return c ? <PoolFor c={c} /> : null;
}

/**
 * The back / fade sheet (`#shPool`), opened from the Edge tag on any call. Shows the call's odds line (what the
 * stop and the take score and where it starts), then, for someone else's call: how the pool splits, your own bet,
 * the amount (100 / 250 / 500 / 1,000) and Back / Fade with an estimated payout, while the call is open.
 * For your own call it shows your stake and what the take pays instead. Your balance is at the bottom.
 * Open it with `openPool(call)` from core/coins.
 * Prototype: the template in `openPool(c)` in coins.js. Events: pool, coins, callClosed.
 */
export function PoolSheet() {
  return <Sheet id="shPool"><PoolBody /></Sheet>;
}
