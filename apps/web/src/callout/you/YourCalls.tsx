'use client';
import { CoinDot, PnlPill, SideTag, WaveBars } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { CallEdge } from '../shared/EdgeBits';
import { CALLS, pnlCall, statusTxt } from '../core/calls';
import { agoTxt, mmss, sgnPct } from '../core/format';
import { playCall } from '../core/trade';
import { useBus } from '../react/hooks';

/**
 * The calls you posted, newest first: market, side, where the call stands, its result so far, the recording
 * (or `TX` for a typed thesis), the thesis, listens, copies, its Edge and how long ago you posted it.
 * Tapping a call plays it.
 * Prototype: the `calls` branch of `tabHTML` in `renderYou` and its `[data-c]` handler (ui2.js).
 * Events: calls, callClosed, tick, you.
 */
export function YourCalls() {
  useBus('calls', 'callClosed', 'tick', 'you');
  const mine = CALLS.filter((c) => c.a === 'you');
  if (!mine.length) return <div className="empty">No calls yet. After you open a trade you can say why. That recording becomes your call, and it gets graded.</div>;
  return (
    <>
      {mine.map((c) => {
        const r = pnlCall(c);
        return (
          <button key={c.id} className={'pos ' + c.side} data-c={c.id} style={{ textAlign: 'left' }} onClick={() => playCall(c)}>
            <div className="h">
              <CoinDot pair={c.pair} /><b>{c.pair.s}/USDT</b><SideTag side={c.side} />
              <span className={'tag ' + (c.status === 'open' ? 'q' : (c.result as number) > 0 ? 'lead' : 'out')}>{statusTxt[c.status]}</span>
              <PnlPill v={r}>{sgnPct(r)}</PnlPill>
            </div>
            <div className="vnote" style={{ pointerEvents: 'none' }}>
              <span className="vp"><Icon name="play" size={14} /></span>
              <div className="wave"><WaveBars seed={c.id + 7} n={40} /></div>
              <span className="vt">{c.dur ? mmss(c.dur) : 'TX'}</span>
            </div>
            <q>{c.text}</q>
            <div className="sub" style={{ margin: 0 }}><span>{c.listens} listens · {c.copies} copies<CallEdge call={c} /></span><span>{agoTxt(Date.now() - c.t0)}</span></div>
          </button>
        );
      })}
    </>
  );
}
