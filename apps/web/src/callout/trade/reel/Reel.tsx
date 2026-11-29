'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { PAINT, REEL, TAPE, comOf, reelMount, reelPick, reelUnmount, tapeOf } from '../../core/media';
import { go } from '../../core/ui';
import { useBus } from '../../react/hooks';
import { Icon } from '../../ui/Icon';
import { ReelSlide } from './ReelSlide';

/**
 * The reel: a scroll-snap pager of calls and stories on one market, one per screen. The slide on screen is the
 * current one: it is loaded in the player, and plays once you have started playback. The header shows the market,
 * how many slides there are, and `#thX`, which goes back to Trade.
 *
 * Shows full screen inside `#vCalls` on the phone, and in the chart's place (`#tMedia` inside `#vTrade`) on wide
 * layouts; `<MediaPane>` puts it there. It is empty until the calls view is opened for the first time.
 * Prototype: the `#reel` element, `buildReel()`, `reelPick()` and the scroll listener in media.js. Which slide is
 * current comes from the scroll position, read 90 ms after scrolling stops, as in the prototype.
 * Bus events: `reel`.
 */
export function Reel() {
  useBus('reel');
  const sc = useRef<HTMLDivElement>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const L = REEL.RL, built = REEL.gen > 0, scope = REEL.SCOPE;
  /* tell the logic which scroller holds which slides; a jump that was waiting for these slides happens here */
  useLayoutEffect(() => { reelMount(sc.current, L); });
  useLayoutEffect(() => { const el = sc.current; return () => reelUnmount(el); }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  const onScroll = (): void => { clearTimeout(t.current); t.current = setTimeout(reelPick, 90); };
  return (
    <div className="reel" id="reel">
      <div className="reel-f" id="reelF">
        {built ? (
          <div className="th-hd">
            <button className="th-x" id="thX" aria-label="Back to Trade" onClick={() => go('trade')}><Icon name="back" size={18} /></button>
            <span><b>{scope ? scope.s : ''}</b><small>{`${L.length} call${L.length === 1 ? '' : 's'} and stories`}</small></span>
          </div>
        ) : null}
      </div>
      <div className="reel-s" id="reelS" ref={sc} onScroll={onScroll}>
        {!built ? null : L.length ? L.map((x, i) => (
          <ReelSlide key={REEL.gen + ':' + x.id} item={x} index={i} count={comOf(x).length} tape={tapeOf(x)} rolls={TAPE[x.id] ? TAPE[x.id].n : 0} paint={PAINT[x.id]} />
        )) : (
          <div className="ts-line mut" style={{ padding: '180px 24px', textAlign: 'center' }}>{`Nothing on ${scope ? scope.s : 'this coin'} yet.`}</div>
        )}
      </div>
    </div>
  );
}
