'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SHOWS, WATCH, watchLayout } from '../core/show';
import { showing } from '../core/ui';
import { useBus, useEvery, useUI } from '../react/hooks';
import type { Show } from '../types/show';
import { Icon } from '../ui/Icon';
import { openBoutSetup } from '../core/bouts';
import { SEAMS } from '../seams';
import { LiveStage } from './LiveStage';
import { StageControls } from './StageControls';

/* a stable React key per show object: your own bout's show is a new object every time, under the same cfg.key */
const KEYS = new WeakMap<Show, number>();
let keySeq = 0;
const keyOf = (s: Show): number => { let k = KEYS.get(s); if (k == null) { k = ++keySeq; KEYS.set(s, k); } return k; };

/**
 * The swipe hint on the first public show's page: "Swipe for 3 more live shows". It goes away six seconds after
 * the Live view was first seen, or as soon as another show is in view. Phone only (the stylesheet hides it on wide
 * layouts and in full screen). Prototype: the `swipe` element and its timer in watch.js.
 */
export function SwipeHint({ gone }: { /** True once it has done its job. */ gone: boolean }) {
  return <div className={'wswipe' + (gone ? ' gone' : '')}><Icon name="arrowUp" size={14} /><span>{`Swipe for ${SHOWS.length - 1} more live shows`}</span></div>;
}

/**
 * The page dots at the right edge of the Live view: one per show, the one in view lit.
 * Prototype: the `dots` element and `redot()` in watch.js.
 */
export function PageDots({ count, cur }: { /** How many shows are in the feed. */ count: number; /** Index of the show in view, or -1 before the pager has reported. */ cur: number }) {
  return <div className="wdots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} className={i === cur ? 'on' : undefined} />)}</div>;
}

/**
 * The Live screen (`#vLive`): a vertical, snap-scrolling feed with one page per running show. Each page is the
 * show's stage with its control row under it. Your own bout's show is the first page while its room is live. Swipe
 * (or use the show chips on the widest layout) for the next show; the dots say where you are.
 * The pager watches which page is in view, tells each show (`setInView`) and the registry (`WATCH.setCur`, which
 * emits `show`). In 16:9 full screen the view gets the class `full` and the show's page `cur`.
 * Prototype: the feed, `dots`, `swipe`, `cur`, `io`, `redot()` and `syncPriv()`'s page handling in watch.js.
 * Events: ui, live, room.
 */
export function LiveView() {
  useUI();
  useBus('live', 'room');
  const feed = useRef<HTMLDivElement>(null);
  const [dot, setDot] = useState(-1);
  const [gone, setGone] = useState(false);
  const seenAt = useRef(0);
  const shows = WATCH.shows, listKey = shows.map(keyOf).join(), full = WATCH.full(), on = showing('live');

  useEffect(() => { WATCH.feed = feed.current; return () => { WATCH.feed = null; }; }, []);

  /* the pager: which page is in view. Rebuilt whenever a show joins or leaves the feed (the prototype's redot()). */
  useEffect(() => {
    const f = feed.current;
    if (!f || typeof IntersectionObserver === 'undefined') return;
    const SH = WATCH.shows.slice(), pages = Array.from(f.children).filter((e) => e.classList.contains('wpage'));
    const ratio = new Map<Element, number>();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => ratio.set(e.target, e.intersectionRatio));
      SH.forEach((s, i) => { if (!s.dead) s.setInView((ratio.get(pages[i]) || 0) > .02); });
      let best = WATCH.index, bv = -1;
      SH.forEach((_s, i) => { const r = ratio.get(pages[i]) || 0; if (r > bv) { bv = r; best = i; } });
      if (best !== WATCH.index) { WATCH.setCur(best); if (best > 0) setGone(true); }
      setDot(WATCH.index);
    }, { root: f, threshold: [0, .01, .25, .5, .75, .99, 1] });
    pages.forEach((p) => io.observe(p));
    return () => io.disconnect();
  }, [listKey]);

  /* the swipe hint leaves six seconds after the Live view is first seen */
  useEvery(500, () => {
    if (showing('live') && !seenAt.current) seenAt.current = Date.now();
    if (seenAt.current && Date.now() - seenAt.current > 6000) setGone(true);
  }, !gone);

  /* full screen changes the size of every page: measure again once the classes are in the DOM, and stay on the show */
  useLayoutEffect(() => {
    watchLayout();
    const s = WATCH.shows.find((x) => x.full);
    if (s) s.showMe();
  }, [full]);

  return (
    <section className={'view' + (on ? ' on' : '') + (full ? ' full' : '')} id="vLive">
      {!shows.length && SEAMS.live ? (
        /* with our server and nobody live: say so in his style, and how to go on air (docs/CALLOUT.md) */
        <div style={{ height: '100%', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ width: '100%', maxWidth: 420 }}>
            <div className="opt">
              <span className="i up">
                <Icon name="live" size={18} />
              </span>
              <span>
                <b>Nobody is live right now</b>
                <small>
                  Bouts and shows appear here the moment they go on air. Start one, or call out your friends.
                </small>
              </span>
            </div>
            <div className="btns" style={{ marginTop: 14 }}>
              <button className="btn ghost" onClick={() => openBoutSetup('solo')}>
                Solo
              </button>
              <button className="btn" onClick={() => openBoutSetup()}>
                New bout
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="wscroll" id="wScroll" ref={feed}>
        {shows.map((s) => {
          const i = SHOWS.indexOf(s.cfg);
          return (
            <section key={keyOf(s)} className={'wpage' + (s.cfg.priv ? ' priv' : '') + (s.full ? ' cur' : '')} data-i={s.cfg.priv ? 'you' : i}>
              <LiveStage show={s} />
              <StageControls show={s} />
              {i === 0 ? <SwipeHint gone={gone} /> : null}
            </section>
          );
        })}
      </div>
      <PageDots count={shows.length} cur={dot} />
    </section>
  );
}
