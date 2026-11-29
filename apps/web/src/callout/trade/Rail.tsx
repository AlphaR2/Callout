'use client';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { agoTxt, fmt, sgnPct } from '../core/format';
import { chgOf } from '../core/market';
import { RAIL, railHoldNow, railItems, railKey, railStep, railTap } from '../core/trade';
import { useBus, useRaf, useUI } from '../react/hooks';
import type { RailItem } from '../types/trade';

/** One button on the rail. `now` is when the rail last rebuilt its items (the age of a call is as of then). */
function RailButton({ it, now }: { it: RailItem; now: number }) {
  const tap = (): void => railTap(it);
  if (it.kind === 'live') {
    return <button className="tq tql" data-sh={it.key} onClick={tap}><i /><span>{it.title}</span><small>{'live' + (it.solo ? ' · solo' : '')}</small></button>;
  }
  if (it.kind === 'quote') {
    const p = it.pair, ch = chgOf(p);
    return <button className="tq" data-p={p.s} onClick={tap}><b>{p.s}</b><span className="q">{fmt(p.price)}</span><em className={ch >= 0 ? 'up' : 'dn'}>{sgnPct(ch)}</em></button>;
  }
  if (it.kind === 'call') {
    const c = it.call;
    return <button className="tq tqc" data-c={c.id} onClick={tap}><i className={c.side} /><span>{`${c.A.name} · ${c.side} ${c.pair.s}`}</span><small>{agoTxt(now - c.t0)}</small></button>;
  }
  const p = it.promo;
  return <button className={'tq tqp ' + (it.taken ? 'off' : '')} data-pr={p.id} onClick={tap}><span>{p.label}</span><small>{it.taken ? 'taken' : p.sub || ''}</small></button>;
}

/**
 * The rail (`#tTape`): one strip that scrolls by itself, with live shows, the other markets' prices, new calls
 * and promos such as the daily bonus. Every item is a button that does one thing (see `railTap`). A finger or
 * the wheel can pull it back to find an item; it carries on from there 2.6 s later. A mouse over it pauses it.
 * The app shell mounts it above the views on the phone; `TradeHeader` mounts it in Trade's top bar on wide layouts.
 * The items are rendered twice in a row so the strip can wrap without a jump.
 * Prototype: `paintTape`, `railTap` and the rail's scroll loop in ui1.js.
 * Events: tick (prices), tape, room, view, mode, ui (the item list).
 */
export function Rail() {
  const ui = useUI();
  const epoch = useBus('tape', 'room', 'view', 'mode');
  useBus('tick');
  const ref = useRef<HTMLDivElement>(null);
  const still = useRef(false);
  const key = railKey() + '|' + epoch + '|' + ui.view + '|' + ui.mode;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const built = useMemo(() => ({ items: railItems(), now: Date.now() }), [key]);

  useEffect(() => {
    still.current = !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches);
    return () => { RAIL.over = false; };
  }, []);
  /* a rebuilt strip starts where the old one was */
  useLayoutEffect(() => { if (ref.current) ref.current.scrollLeft = RAIL.x; }, [key]);
  /* the rail is a real scroll strip that moves itself */
  useRaf((ts) => {
    const T = ref.current, tr = T && T.offsetParent ? T.firstElementChild : null;
    if (!T || !tr) { RAIL.t = ts; return; }
    const x = railStep(ts, T.scrollLeft, tr.scrollWidth / 2, T.clientWidth, still.current);
    if (x != null) T.scrollLeft = x;
  });

  const hold = (): void => railHoldNow();
  return (
    <div
      ref={ref}
      className="t-tape"
      id="tTape"
      aria-label="Rail: markets, calls, live shows"
      onPointerDown={hold}
      onTouchStart={hold}
      onTouchMove={hold}
      onWheel={hold}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') RAIL.over = true; }}
      onPointerLeave={() => { RAIL.over = false; }}
    >
      <div className="tp-track">
        {built.items.map((it, i) => <RailButton key={'a' + i} it={it} now={built.now} />)}
        {built.items.map((it, i) => <RailButton key={'b' + i} it={it} now={built.now} />)}
      </div>
    </div>
  );
}
