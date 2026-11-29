'use client';
import { Avatar, CoinDot, PnlPill, VTick } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { AN, recLine } from '../core/calls';
import { agoTxt, sgnPct } from '../core/format';
import { chgOf, pairOf } from '../core/market';
import { ST } from '../core/state';
import { openAnalyst, setTrade } from '../core/trade';
import { go } from '../core/ui';
import { unsave } from '../core/you';
import { useBus } from '../react/hooks';
import type { Pair } from '../types/market';

/**
 * Your library: the Zuby answers you saved (with a button to remove each), the analysts you follow (tap one to
 * open their page) and the markets you follow (tap one to open its chart on Trade).
 * Prototype: the last branch of `tabHTML` in `renderYou` and its `[data-uns]`, `[data-an]`, `[data-pr]` handlers
 * (ui2.js). Events: you, tick, callClosed.
 */
export function LibraryList() {
  useBus('you', 'tick', 'callClosed');
  const saved = ST.saved, follows = [...ST.follows].filter((k) => k !== 'you' && AN[k]), coins = [...ST.coins].map((s) => pairOf(s)).filter((p): p is Pair => !!p);
  return (
    <>
      {saved.length ? (
        <>
          <div className="h-sec" style={{ marginTop: 4 }}>Saved from Zuby</div>
          {saved.map((x, k) => (
            <div className="crow zsv" key={x.m.id + ':' + x.t}>
              <span className="g" style={{ background: 'var(--tint-corner-b-16)', color: 'var(--event-violet)' }}><Icon name="agent" size={14} /></span>
              <span className="m"><b>{x.title || x.txt.slice(0, 60)}</b><small>{x.pair} · {agoTxt(Date.now() - x.t)}</small><q>{x.txt}</q></span>
              <button className="xb" data-uns={k} aria-label="Remove" onClick={() => unsave(k)}><Icon name="x" size={12} /></button>
            </div>
          ))}
        </>
      ) : null}
      <div className="h-sec" style={saved.length ? undefined : { marginTop: 4 }}>Analysts you follow</div>
      {follows.length ? follows.map((k) => (
        <button className="crow" data-an={k} key={k} onClick={() => openAnalyst(k)}>
          <Avatar analyst={AN[k]} cls="s" />
          <span className="m"><b>{AN[k].name}<VTick size={14} /></b><small>{recLine(k)}</small></span>
          <span className="r mut"><Icon name="arrowRight" size={16} /></span>
        </button>
      )) : <div className="empty">Follow an analyst from any call. Their new calls play first.</div>}
      <div className="h-sec">Assets you follow</div>
      {coins.length ? coins.map((p) => {
        const ch = chgOf(p);
        return (
          <button className="crow" data-pr={p.s} key={p.s} onClick={() => { setTrade(p, ST.tf); go('trade'); }}>
            <CoinDot pair={p} />
            <span className="m"><b>{p.s}/USDT</b><small>{p.name}</small></span>
            <span className="r"><PnlPill v={ch}>{sgnPct(ch)}</PnlPill></span>
          </button>
        );
      }) : <div className="empty">Star an asset in the picker on Trade.</div>}
    </>
  );
}
