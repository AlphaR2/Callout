'use client';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { emit } from '../../core/bus';
import { CHAT, railList } from '../../core/predictions';
import { useBus } from '../../react/hooks';
import type { ChatShow } from '../../types/predictions';
import { PredictionCard } from './PredictionCard';

export interface PredictionsRailProps {
  /** The show whose predictions are pinned. */
  show: ChatShow;
}
/**
 * The predictions pinned above a show's chat: one card at a time in a sideways carousel, open ones first, then
 * the last six that settled. The line above the cards says how many are open and, with more than one card, shows
 * a dot per card and a `2/3` counter. Hidden while the show has no predictions.
 * The sideways scrolling stays imperative: the card in view is worked out from the scroll position (`CHAT.idx`),
 * and requests to scroll (`CHAT.to`, set by `railTo(id)` / `toMarket()` in core/predictions) are carried out here.
 * Prototype: `railSync()`, `railDots()`, `railTo(id)`, `toMarket()`. Events: chat.
 */
export function PredictionsRail({ show }: PredictionsRailProps) {
  useBus('chat');
  const R = useRef<HTMLDivElement>(null);
  const L = railList(show), n = L.length, open = L.filter((m) => m.status === 'open').length, i = Math.max(0, Math.min(n - 1, CHAT.idx));
  /* railDots: which card is in view, from the scroll position */
  const dots = useCallback(() => {
    const r = R.current;
    if (!r) return;
    const cs = r.querySelectorAll<HTMLElement>('.mcard');
    const k = cs.length ? Math.min(cs.length - 1, Math.round(r.scrollLeft / Math.max(1, cs[0].offsetWidth + 10))) : 0;
    if (k !== CHAT.idx) { CHAT.idx = k; emit('chat'); }
  }, []);
  useLayoutEffect(() => {
    const r = R.current;
    if (!r) return;
    if (CHAT.to != null) {
      const id = CHAT.to;
      CHAT.to = null;
      if (!id) r.scrollTo({ left: 0, behavior: 'smooth' });   /* toMarket */
      else {                                                  /* railTo */
        const c = r.querySelector<HTMLElement>(`.mcard[data-m="${id}"]`);
        if (c) r.scrollTo({ left: r.scrollLeft + c.getBoundingClientRect().left - r.getBoundingClientRect().left, behavior: 'smooth' });
      }
    }
    dots();
  });
  return (
    <div className="chmk" id="chMk" hidden={!n}>
      <div className="chmk-h" id="chMkN">
        {n ? <span className="o">{open ? open + ' open' : 'All settled'}</span> : null}
        {n > 1 ? <span className="pg">{L.map((m, k) => <i key={m.id} className={k === i ? 'on' : ''} />)}</span> : null}
        {n > 1 ? <span className="c mono">{`${i + 1}/${n}`}</span> : null}
      </div>
      <div className="chmk-r" id="chMkR" ref={R} data-k={L.map((m) => m.id).join(',')} onScroll={() => requestAnimationFrame(dots)}>
        {L.map((m) => <PredictionCard key={m.id} market={m} />)}
      </div>
    </div>
  );
}
