'use client';
import { useReducer, type ReactNode } from 'react';
import { BOUT, BS, bClock, boutLobbySec, boutSetupGo, boutStart, closeBoutSetup, lenClock, lenTxt, openBouts } from '../core/bouts';
import { initials } from '../core/calls';
import { PAIRS } from '../core/market';
import { FRIENDS, roomEnd } from '../core/room';
import { ST } from '../core/state';
import { showing, toast } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import type { BoutSetup, BoutWhen } from '../types/bouts';
import type { Friend, Room, RoomFriend } from '../types/core';
import { Icon, Led } from '../ui/Icon';

/** The page header: back button, title and one line under it. Prototype: `bHead(title, sub)`. */
function Head({ title, sub, onBack }: { title: ReactNode; sub: ReactNode; onBack: () => void }) {
  return (
    <div className="bp-head">
      <button className="xb" id="bpBack" aria-label="Back" onClick={onBack}><Icon name="back" size={16} /></button>
      <div><h2>{title}</h2><small>{sub}</small></div>
    </div>
  );
}

/** A segmented choice: one button per option, the current one has class `on`. Prototype: `bSeg(id, opts, cur)`. */
function Seg<K extends string | number>({ id, opts, cur, onPick }: { id: string; opts: [K, string][]; cur: K; onPick: (k: K) => void }) {
  return (
    <div className="seg bs" id={id}>
      {opts.map(([k, l]) => <button key={k} className={String(k) === String(cur) ? 'on' : ''} data-k={k} onClick={() => onPick(k)}>{l}</button>)}
    </div>
  );
}

/** The big LED countdown to the bell on the lobby page. Events: tick, room. */
function LobbyClock() {
  useBus('tick', 'room');
  return <div id="lobClock"><Led {...bClock(boutLobbySec(), 'count', false)} h={56} /></div>;
}

/** How far an invite has got, as the tag on a seat: [tag class, label]. */
const TAG_OF: Record<RoomFriend['st'], [string, string]> = { sent: ['q', 'Sent'], notified: ['q', 'Notified'], seen: ['rare', 'Seen'], joined: ['lead', 'In'] };

/** The lobby: the countdown to the bell, the four seats (one for a solo session), what your friends were sent, and Cancel / Start now. */
function Lobby({ room: R }: { room: Room }) {
  const hosted = !!R.host, rounds = R.rounds as number;
  const seats: (RoomFriend | 'you' | null)[] = ['you', ...R.friends.slice(0, 3)];
  while (!R.solo && seats.length < 4) seats.push(null);
  const cancel = (): void => { roomEnd(); toast(hosted ? 'You left the bout' : 'Bout cancelled'); openBouts(); };
  return (
    <>
      <Head title={R.title} sub={`${R.market ? R.market + ' only' : 'Any market'} · ${rounds} round${rounds > 1 ? 's' : ''} of ${lenTxt(R.len as number)} · $10,000 at ${BOUT.lev}×`} onBack={() => openBouts()} />
      <div className="lobc"><span className="lbl">Bell in</span><LobbyClock /></div>
      <div className="seats">
        {seats.map((x, k) => {
          if (!x) return <div className="seat off" key={k}><span className="av">+</span><b>{R.open ? 'Open seat' : 'Empty'}</b><span className="tag q">{R.open ? 'Waiting' : '–'}</span></div>;
          if (x === 'you') return <div className="seat you" key={k}><span className="av you">YU</span><b>@you</b><span className="tag you">Ready</span></div>;
          const host = x === R.friends[0] && hosted;
          return <div className={'seat ' + (x.st === 'joined' ? 'in' : '')} key={k}><span className="av">{initials(x.f.n)}</span><b>@{x.f.h}</b><span className={'tag ' + (host ? 'ai' : TAG_OF[x.st][0])}>{host ? 'Host' : TAG_OF[x.st][1]}</span></div>;
        })}
      </div>
      {hosted || R.solo ? null : (
        <div className="ntf">
          <span className="app-l">WHAT YOUR FRIENDS GOT</span><b>@you</b>{` called you out to a bout: ${R.market ? R.market + ' only' : 'any market'}, ${rounds} round${rounds > 1 ? 's' : ''}${R.msg ? `. "${R.msg}"` : ''}. Tap to take a seat.`}
        </div>
      )}
      <div className="opt" style={{ marginTop: 10 }}>
        <span className="i up"><Icon name="trade" size={18} /></span>
        <span><b>You trade from your Trade tab</b><small>{R.solo ? 'At the bell your Trade screen goes on air with the full broadcast: clock, overlays, results. Only you trade. Anyone can watch it in Live.' : 'At the bell your Trade screen goes on air. Friends and viewers watch it in Live.'}</small></span>
      </div>
      <div className="btns" style={{ marginTop: 14 }}>
        <button className="btn ghost" id="lobCancel" onClick={cancel}>{hosted ? 'Leave the bout' : R.solo ? 'Cancel' : 'Cancel bout'}</button>
        {hosted ? null : <button className="btn" id="lobGo" onClick={() => boutStart()}>Start now</button>}
      </div>
      {R.host ? <div className="risk">@{R.host.h} starts the bout</div> : null}
    </>
  );
}

/** The setup form: With friends or Solo, who, open seats, market, rounds, round length (solo), when, a message, and the button that creates the bout. */
function Setup({ draft: S }: { draft: BoutSetup }) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  /** change the draft in place, then draw the page again (the prototype called `renderBoutPage()` here) */
  const upd = (fn: () => void): void => { fn(); redraw(); };
  const pick = (f: Friend): void => {
    if (S.pick.has(f)) S.pick.delete(f);
    else if (S.pick.size >= 3) { toast('Four seats: you and three others'); return; }
    else S.pick.add(f);
    redraw();
  };
  const n = S.pick.size, can = S.solo || n > 0 || S.open;
  return (
    <>
      <Head title={S.solo ? 'Solo session' : 'New bout'} sub={S.solo ? 'Only you trade. The full broadcast, on your own clock.' : 'You and up to three others. Same clock, same account, ranked on risk.'} onBack={closeBoutSetup} />
      <Seg id="bsMode" opts={[['duel', 'With friends'], ['solo', 'Solo']]} cur={S.solo ? 'solo' : 'duel'} onPick={(k) => upd(() => { S.solo = k === 'solo'; })} />
      {S.solo ? (
        <div className="opt" style={{ marginTop: 12 }}>
          <span className="i up"><Icon name="live" size={18} /></span>
          <span><b>Your screen, on air</b><small>Clock, overlays, round results and Zuby’s call to beat. Made for analysts: set the timer, trade, and share the session.</small></span>
        </div>
      ) : null}
      <div hidden={S.solo}>
        <div className="h-sec">Who</div>
        <div className="fr-grid">
          {FRIENDS.map((f) => <button key={f.h} className={'fr ' + (S.pick.has(f) ? 'on' : '')} data-h={f.h} onClick={() => pick(f)}><span className="av">{initials(f.n)}</span><span>@{f.h}</span></button>)}
        </div>
        <button className="sw-row" id="bsOpen" onClick={() => upd(() => { S.open = !S.open; })}><span>Open the empty seats<small>Anyone watching Live can take a seat you did not fill</small></span><i className={'sw ' + (S.open ? 'on' : '')} /></button>
      </div>
      <div className="h-sec">Market</div>
      <Seg id="bsMkt" opts={[['any', 'Any'], ...PAIRS.slice(0, 4).map((p): [string, string] => [p.s, p.s])]} cur={S.market} onPick={(k) => upd(() => { S.market = k; })} />
      <div className="h-sec">Rounds</div>
      <Seg id="bsRnd" opts={[[1, '1'], [3, '3'], [5, '5']]} cur={S.rounds} onPick={(k) => upd(() => { S.rounds = k; })} />
      {S.solo ? (
        <>
          <div className="h-sec">Round length</div>
          <Seg id="bsLen" opts={[[60, '1 min'], [120, '2 min'], [300, '5 min'], [600, '10 min']]} cur={S.len} onPick={(k) => upd(() => { S.len = k; })} />
        </>
      ) : null}
      <div className="brules"><span><b>{lenClock(S.solo ? S.len : 120)}</b>per round</span><span><b>$10,000</b>each round</span><span><b>{BOUT.lev}×</b>leverage</span><span><b>15%</b>guardrail</span></div>
      <div className="h-sec">When</div>
      <Seg<BoutWhen> id="bsWhen" opts={[['now', 'Now'], ['5m', 'In 5 min'], ['1h', 'In 1 hour']]} cur={S.when} onPick={(k) => upd(() => { S.when = k; })} />
      <textarea className="ta" id="bsMsg" rows={2} maxLength={140} placeholder="Add a message for the call-out" style={{ marginTop: 14 }} hidden={S.solo} value={S.msg} onChange={(e) => upd(() => { S.msg = e.target.value; })} />
      <button className="btn lg" id="bsGo" style={{ width: '100%', marginTop: 14 }} disabled={!can} onClick={() => boutSetupGo()}>
        {S.solo ? 'Start solo session' : n ? `Call out ${n} friend${n > 1 ? 's' : ''}` : S.open ? 'Open the bout' : 'Pick friends to call out'}
      </button>
      <div className="risk">Paper money · simulated prices · not advice</div>
    </>
  );
}

/**
 * The bout page: one full screen under the You tab with two faces.
 * - Setup (`openBoutSetup()`): a new bout with friends or a solo session. Pick who to call out (up to three),
 *   open the empty seats, the market, the number of rounds, the round length (solo), when it starts and a
 *   message. The main button changes its label with what you picked and creates the lobby.
 * - Lobby (while `ST.room.status === 'lobby'`): the countdown to the bell, the seats filling up, Cancel and Start now.
 * Mounted by the shell (`CalloutApp`); it has class `on` while the view is `bout`.
 * Prototype: `renderBoutPage`, `bHead`, `bSeg` in bout.js and the `#lobClock` part of `boutPaint`.
 * Events: ui, room, bout (the lobby clock also ticks).
 */
export function BoutView() {
  useUI();
  useBus('room', 'bout');
  const R = ST.room;
  return (
    <section className={'view' + (showing('bout') ? ' on' : '')} id="vBout">
      <div className="page" id="boutPage">
        {R && R.status === 'lobby' ? <Lobby room={R} /> : BS ? <Setup draft={BS} /> : null}
      </div>
    </section>
  );
}
