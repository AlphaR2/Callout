'use client';
import { SEAMS } from '../seams';
import {
  BOUT, bClock, boutForfeit, boutInviteAccept, boutInviteDecline, boutLobbySec, boutPriv, boutQueue, boutQueued, bSgn,
  openBoutSetup, openSoloShare,
} from '../core/bouts';
import { initials } from '../core/calls';
import { agoTxt, pad2 } from '../core/format';
import { ST } from '../core/state';
import { go } from '../core/ui';
import { PredictionRows } from '../live/chat/PredictionRows';
import { useBus } from '../react/hooks';
import { BoutEdge } from '../shared/EdgeBits';
import type { BoutRecord, BoutShow } from '../types/bouts';
import { PnlPill } from '../ui/Bits';
import { Icon, Led } from '../ui/Icon';

/** an Accept or Decline of this invite is on its way to our server */
const answering = (id: number, accept: boolean): boolean => {
  const p = SEAMS.bouts?.pending();
  return !!p && p.k === 'reply' && p.id === id && p.accept === accept;
};

/** Props of `BoutsTab`. */
export interface BoutsTabProps {
  /**
   * Also list the bout invites that are waiting for an answer, each with Decline and Accept.
   * Off by default, as in the prototype: its invites block is switched off there (`if(false)`), because invites
   * are answered from the notifications sheet.
   */
  invites?: boolean;
}

/** The LED in the "Now" row: the round clock while you are seated, the countdown to the bell while your lobby is open. Events: tick, bout, room. */
function NowClock() {
  useBus('tick', 'bout', 'room');
  const sh = BOUT.on ? BOUT.show : null, R = ST.room;
  let face = null;
  if (sh) { const i = sh.info(); face = bClock(i.sec, i.ph, i.fm); }
  else if (R && R.status === 'lobby') face = bClock(boutLobbySec(), 'count', false);
  return <span className="bl" id="byClock">{face ? <Led {...face} h={16} /> : null}</span>;
}

/** The line under the title of the bout you are seated in: round, place and profit. Events: tick, bout. */
function NowSub() {
  useBus('tick', 'bout');
  const sh = BOUT.on ? BOUT.show : null;
  if (!sh) return <small id="bySub" />;
  const i = sh.info();
  return <small id="bySub">{`Round ${i.round} of ${i.rounds} · #${i.rank || '–'} of ${i.n} · ${bSgn(i.eq - BOUT.cap)}`}</small>;
}

/** The line under the show you are queued for: how long until its next bout. Events: tick, bout. */
function QueueSub({ show }: { show: BoutShow }) {
  useBus('tick', 'bout');
  const n = Math.round(show.nextIn());
  return <small id="bqSub">{`Next bout in about ${Math.floor(n / 60)}:${pad2(n % 60)}`}</small>;
}

/** One finished bout in the results list. */
function ResultRow({ bout: b, index: k, rematch }: { bout: BoutRecord; index: number; rematch: boolean }) {
  return (
    <div className="crow">
      <span className={`g ${b.belt ? 'ok' : b.out ? 'no' : ''}`}><Icon name={b.belt ? 'trophy' : b.out ? 'x' : 'check'} size={14} /></span>
      <span className="m">
        <b>{b.title}</b>
        <small>
          {b.left ? 'Left early' : b.out ? 'Tapped out' : b.solo ? 'Solo' : `#${b.rank} of ${b.n}`}
          <BoutEdge bout={b} />
          {` · ${b.solo ? `${b.rounds}×${b.len >= 60 ? b.len / 60 + ' min' : b.len + 's'}` : `${b.rounds} round${b.rounds > 1 ? 's' : ''}`} · ${agoTxt(Date.now() - b.t)}`}
        </small>
      </span>
      {b.solo ? <button className="btn sm quiet" data-b="share" data-i={k} onClick={() => openSoloShare(b)}>Share</button> : null}
      {rematch ? <button className="btn sm quiet" data-b="re" data-i={k} onClick={() => { const sid = (b as { sid?: string }).sid; if (SEAMS.bouts && sid) SEAMS.bouts.setup(false, sid); else openBoutSetup(b.friends, b.market); }}>Rematch</button> : null}
      <span className="r"><PnlPill v={b.pl}>{bSgn(b.pl)}</PnlPill></span>
    </div>
  );
}

/**
 * The Bouts tab of the You screen (on wide layouts, the Bouts panel).
 * - "Now": the bout you are seated in (Leave bout, Go to your screen), or your lobby (Open lobby), or your bout
 *   that is still running without you (Watch); and the public show you are queued for (Leave).
 * - Your predictions (`PredictionRows`).
 * - "Results": every bout you played with its place, Edge, rounds and profit; Share on a solo session and
 *   Rematch on the latest private bout you hosted.
 * `YouView` renders it when `YOU.tab === 'bouts'`. Prototype: `boutsHTML` + `boutsBind` in bout.js, and the
 * `#byClock` / `#bySub` / `#bqSub` part of `boutPaint`. Events: bout, room, you (the clocks also tick).
 */
export function BoutsTab({ invites = false }: BoutsTabProps) {
  useBus('bout', 'room', 'you');
  const R = ST.room, sh = BOUT.on ? BOUT.show : null, q = boutQueued();
  const belts = ST.bouts.filter((b) => b.belt).length;
  const firstRematch = ST.bouts.findIndex((x) => x.priv && x.friends && x.friends.length);
  const watch = (): void => {
    const P = boutPriv();
    go('live');
    if (P) requestAnimationFrame(() => { if (P.showMe) P.showMe(); });
  };
  const unqueue = (): void => { const s = boutQueued(); if (s) boutQueue(s); };
  return (
    <>
      {/* our server: a link to EarnDuel's guide to bouts and Edge (29 Nov 2026; docs/CALLOUT.md) */}
      {SEAMS.me ? <button className="btn sm quiet" id="yGuide" style={{ marginBottom: 10 }} onClick={() => SEAMS.me?.guide()}>How Edge works</button> : null}
      {sh || R || q ? (
        <>
          <div className="h-sec">Now</div>
          {sh ? (
            <div className="binv on">
              <div className="r"><NowClock /><span className="m"><b>{sh.cfg.title}</b><NowSub /></span><span className="tag live">Live</span></div>
              <div className="btns">
                <button className="btn sm quiet" data-b="leave" onClick={() => boutForfeit()}>Leave bout</button>
                <button className="btn sm ghost" data-b="screen" onClick={() => go('trade')}>Go to your screen</button>
              </div>
            </div>
          ) : R && R.status === 'lobby' ? (
            <div className="brow">
              <NowClock />
              <span className="m"><b>{R.title}</b><small>{`Lobby · ${R.friends.filter((x) => x.st === 'joined').length} of ${R.friends.length} in${R.market ? ' · ' + R.market + ' only' : ''}`}</small></span>
              {/* our server: the lobby is EarnDuel's (the console's, or your pass) (28 Nov 2026) */}
              <button className="btn sm ghost" data-b="lobby" onClick={() => (SEAMS.bouts ? SEAMS.bouts.enter() : go('bout'))}>Open lobby</button>
            </div>
          ) : R && SEAMS.bouts && R.status === 'live' ? (
            /* our server: your bout is on air on EarnDuel's desk (or console) (28 Nov 2026) */
            <div className="brow">
              <span className="tag live">Live</span>
              <span className="m"><b>{R.title}</b><small>On air now</small></span>
              <button className="btn sm ghost" data-b="desk" onClick={() => SEAMS.bouts?.enter()}>Go to your desk</button>
            </div>
          ) : R ? (
            <div className="brow">
              <span className={'tag ' + (R.over ? 'lead' : 'out')}>{R.over ? 'Done' : 'Out'}</span>
              <span className="m"><b>{R.title}</b><small>{R.over ? 'The result is in. The show is wrapping up' : 'Still running without you'}</small></span>
              <button className="btn sm ghost" data-b="watch" onClick={watch}>Watch</button>
            </div>
          ) : null}
          {q ? (
            <div className="brow">
              <span className="tag q">Queued</span>
              <span className="m"><b>{q.cfg.title}</b><QueueSub show={q} /></span>
              <button className="btn sm quiet" data-b="unq" onClick={unqueue}>Leave</button>
            </div>
          ) : null}
        </>
      ) : null}
      {invites && ST.invites.length ? (
        <>
          <div className="h-sec">Invites</div>
          {ST.invites.map((v) => (
            <div className="binv" key={v.id}>
              <div className="r">
                <span className="av s">{initials(v.f.n)}</span>
                <span className="m"><b>@{v.f.h} called you out</b><small>{`${v.market || 'Any market'} · ${v.rounds} round${v.rounds > 1 ? 's' : ''} · ${agoTxt(Date.now() - v.t)}`}</small></span>
              </div>
              {v.msg ? <q>{v.msg}</q> : null}
              <div className="btns">
                {/* our server: the answer is on its way (28 Nov 2026) */}
                <button className="btn sm quiet" data-b="no" data-i={v.id} disabled={!!SEAMS.bouts?.pending()} onClick={() => boutInviteDecline(v.id)}>{answering(v.id, false) ? 'Declining…' : 'Decline'}</button>
                <button className="btn sm ghost" data-b="yes" data-i={v.id} disabled={!!SEAMS.bouts?.pending()} onClick={() => boutInviteAccept(v.id)}>{answering(v.id, true) ? 'Joining…' : 'Accept'}</button>
              </div>
            </div>
          ))}
        </>
      ) : null}
      <PredictionRows />
      <div className="h-sec">Results{ST.bouts.length ? ` · ${ST.bouts.length} bout${ST.bouts.length > 1 ? 's' : ''} · ${belts} belt${belts === 1 ? '' : 's'}` : ''}</div>
      {ST.bouts.length
        ? ST.bouts.map((b, k) => <ResultRow key={b.t + ':' + k} bout={b} index={k} rematch={!!(b.priv && b.friends && b.friends.length) && k === firstRematch} />)
        : <div className="empty">No bouts yet. Start one and call out your friends.</div>}
    </>
  );
}
