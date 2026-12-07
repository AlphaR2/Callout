'use client';
import { useRef } from 'react';
import { CALLS, statusTxt, wordAt } from '../core/calls';
import { sgnPct } from '../core/format';
import { Player } from '../core/player';
import { ST } from '../core/state';
import { mediaShow } from '../core/media';
import { readCur, readFull, readNext, readToggle } from '../core/trade';
import { showing } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import { EdgeTag } from '../shared/EdgeTag';
import type { Call } from '../types/core';
import { SideTag } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { LevelMeter } from './LevelMeter';
import { settledOn } from './TradeSide';

/**
 * The line of the call that is being spoken right now (the first line while it is not playing), or, for a call
 * that has hit its target or stop, how it ended. Events: ptick, player.
 */
function MemoLine({ call: c, live }: { call: Call; live: boolean }) {
  useBus(...(live ? ['ptick', 'player'] : []));
  const mine = Player.call === c, wi = mine ? wordAt(c, Player.t) : 0, l = c.lines.find((q) => wi >= q.s && wi < q.e) || c.lines[0];
  return <>{c.status && c.status !== 'open' && c.status !== 'closed' ? `${statusTxt[c.status]} ${sgnPct(c.result as number)}` : c.words.slice(l.s, l.e).join(' ')}</>;
}

/**
 * The voice memo bar under the chart on the phone (`#mini`): the call on this market as a voice memo. Play or
 * pause, who is speaking, their side and the call's Edge, the line being spoken, Next (the next call here, then
 * the next market that has one), full screen (opens the reel on this call, as does a swipe up), and the level
 * meter that follows the voice. Hidden when the market has no call. The stylesheet hides it on wide layouts,
 * where the read in the side panel takes its place.
 * Prototype: `paintMini` in ui1.js. Events: tick, player, trade, side, calls, callClosed (and ptick for the line).
 */
export function MemoBar() {
  useUI();
  const live = showing('trade');
  useBus(...(live ? ['tick', 'player', 'trade', 'side', 'calls', 'callClosed'] : []));
  const y0 = useRef<number | null>(null);
  const c = readCur(ST.pair);
  /* no open call: the way to the market's calls is the line under TRADE and ALERT (CallsLine) */
  if (!c) return null;
  const post = !CALLS.includes(c), mine = Player.call === c, pl = mine && Player.playing;
  const full = (): void => readFull(c);
  return (
    <div
      className={'mini' + (post ? ' co-post' : c.side ? ' co-' + c.side : '')}
      id="mini"
      onTouchStart={(e) => { y0.current = e.touches[0].clientY; }}
      onTouchEnd={(e) => { if (y0.current != null && y0.current - e.changedTouches[0].clientY > 40) full(); y0.current = null; }}
    >
      <div className="np">
        <div className="sd"><button className="vp" id="mPP" onClick={() => readToggle(c)}><Icon name={pl ? 'pause' : 'play'} size={14} /></button></div>
        <button className="m" id="mOpen" aria-label="Watch full screen" onClick={full}>
          <b>
            <span className={'vm' + (pl ? ' on' : '')} aria-hidden="true"><i /><i /><i /><i /><i /></span>
            <span className="mnm">{c.A.name}</span>{' '}
            {post ? <span className="tag you">Studio</span> : <><SideTag side={c.side} /><EdgeTag call={c} short id="mEg" className="egv egm" /></>}
          </b>
          <small id="mLine"><MemoLine call={c} live={live} /></small>
        </button>
        <div className="sd r">
          <button className="xb nxt" id="mNext" aria-label="Next call" onClick={readNext}><Icon name="next" size={16} /></button>
          <button className="xb" id="mFull" aria-label="Watch full screen" onClick={full}><Icon name="expand" size={14} /></button>
        </div>
      </div>
      <LevelMeter key={c.id} id="mEq" call={c} />
      <button className="mini-more" id="mAll" onClick={() => mediaShow(ST.pair)}>
        {(() => {
          const n = settledOn(ST.pair).length;
          return n ? `${n} settled · All calls` : 'All calls';
        })()}
      </button>
    </div>
  );
}

/**
 * Phone, no open call on this market: one quiet line under TRADE and ALERT, no box. It says how many calls have
 * settled here and opens the full-screen reel (open and settled calls). Wide layouts have the read panel instead.
 */
export function CallsLine() {
  useUI();
  const live = showing('trade');
  useBus(...(live ? ['tick', 'trade', 'side', 'calls', 'callClosed'] : []));
  if (readCur(ST.pair)) return null;
  const n = settledOn(ST.pair).length;
  return (
    <p className="t-calls" id="mCalls">
      {n ? `${n} settled on ${ST.pair.s} · ` : `No open calls on ${ST.pair.s} · `}
      <button id="mOpen" onClick={() => mediaShow(ST.pair)}>See all calls</button>
    </p>
  );
}
