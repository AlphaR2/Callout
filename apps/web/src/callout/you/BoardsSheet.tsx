'use client';
import type { ReactNode } from 'react';
import { AN, initials } from '../core/calls';
import { RATE, rFmt, rateWhy, ratingOf } from '../core/rating';
import {
  BOARDS_UI,
  bestWeek,
  boardPeople,
  boardRising,
  boardSeason,
  boardSkill,
  openBoards,
  seasonNow,
} from '../core/season';
import { openAnalyst } from '../core/trade';
import { closeSheets } from '../core/ui';
import { useBus } from '../react/hooks';
import type { BoardPerson, BoardRef, BoardTab } from '../types/edge';
import { Avatar, VTick } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

const TABS: [BoardTab, string][] = [['skill', 'Skill'], ['season', 'Season'], ['rising', 'Rising']];

/** Close the sheet and open an analyst's profile. */
const toAnalyst = (k: string): void => { closeSheets(); openAnalyst(k); };

/** The round badge of a row: an analyst's initials, `YU` for you, an icon for Zuby and the bots, else the first two letters of the handle. Prototype: `bAv(r)`. */
function BoardAvatar({ r }: { r: BoardPerson | BoardRef }) {
  if ('ref' in r) return <span className={'av s bref ' + r.ref}><Icon name={r.ref === 'ai' ? 'agent' : 'gear'} size={14} /></span>;
  if (r.an) return <Avatar analyst={AN[r.k]} cls="s" />;
  if (r.you)
    return (
      <span className="av s you">{SEAMS.me?.name ? initials(SEAMS.me.name) : 'YU'}</span>
    ); /* with our server, your initials */
  return <span className="av s">{r.name.replace('@', '').slice(0, 2).toUpperCase()}</span>;
}

/** One person's row: a button that opens the profile for an analyst, a plain row for everyone else. Your own row is highlighted. */
function PersonRow({ r, children }: { r: BoardPerson; children: ReactNode }) {
  const cls = 'brow2' + (r.you ? ' me' : '');
  return r.an || (SEAMS.profile && !r.you) ? (
    <button data-an={r.k} className={cls} onClick={() => toAnalyst(r.k)}>
      {children}
    </button>
  ) : (
    <div className={cls}>{children}</div>
  ); /* with our server, anyone's profile */
}

/** The name of a row, with the verified tick for an analyst. */
function PersonName({ r }: { r: BoardPerson }) {
  return <b>{r.name}{r.an ? <VTick size={12} /> : null}</b>;
}

/** The Skill board: the best-week card, everyone ranked with Zuby and the bots as reference rows, and your own row at the bottom while you are unranked. */
function SkillList({ P }: { P: BoardPerson[] }) {
  /* with our server you are on the boards only once you have scored something: your own Rating fills your row until then */
  const me = P.find((r) => r.you) ?? ({ k: 'you', name: 'You', you: true, R: ratingOf('you'), sp: 0 } as BoardPerson),
    all = boardSkill(P),
    bw = bestWeek();
  let n = 0;
  return (
    <>
      {bw ? (
        <button className="bshow" data-an={bw.k} onClick={() => toAnalyst(bw.k)}>
          <Avatar analyst={AN[bw.k]} cls="s" />
          <span className="m"><small>Best week</small><b>{AN[bw.k].name}</b><em>Day Edge {rFmt(bw.avg)} over {bw.days} days</em></span>
          <Icon name="arrowRight" size={14} />
        </button>
      ) : null}
      {all.map((r) => ('ref' in r ? (
        <div className="brow2 ref" key={r.k}>
          <span className="rk">–</span><BoardAvatar r={r} />
          <span className="m"><b>{r.name}</b><small>{r.ref === 'ai' ? 'The AI. Every rank above it beats Zuby.' : 'A bot that guesses. Every rank above it beats chance.'}</small></span>
          <span className={'v ' + ((r.R.r as number) > 0 ? '' : 'dn')}>{rFmt(r.R.r)}</span>
        </div>
      ) : (
        <PersonRow r={r} key={r.k}>
          <span className="rk">{++n}</span><BoardAvatar r={r} />
          <span className="m"><PersonName r={r} /><small>{r.R.days} active days · day Edge {rFmt(r.R.avg)}</small></span>
          <span className="v">{rFmt(r.R.r)}</span>
        </PersonRow>
      )))}
      {me.R.ranked ? null : (
        <div className="brow2 me out">
          <span className="rk">–</span><BoardAvatar r={me} />
          <span className="m"><b>You</b><small>{rateWhy(me.R)}</small></span>
          <span className="v mut">{Math.min(me.R.days, RATE.minDays)}/{RATE.minDays}</span>
        </div>
      )}
    </>
  );
}

/** The Season board: how points are earned, then everyone by season points. */
function SeasonList({ P }: { P: BoardPerson[] }) {
  return (
    <>
      <div className="bnote">Bouts pay <b>100 / 50 / 25</b> by place, plus <b>5</b> for counting. Calls, trades and solo sessions pay <b>0 to 10</b> by Edge. Only the first three of each a day.</div>
      {boardSeason(P).map((r, i) => (
        <PersonRow r={r} key={r.k}>
          <span className="rk">{i + 1}</span><BoardAvatar r={r} />
          <span className="m"><PersonName r={r} /><small>{r.R.ranked ? `Rating ${rFmt(r.R.r)}` : 'Unranked'}</small></span>
          <span className="v">{r.sp.toLocaleString('en-US')}</span>
        </PersonRow>
      ))}
    </>
  );
}

/** The Rising board: everyone who is not ranked yet, closest first, with a bar of their days toward ten. */
function RisingList({ P }: { P: BoardPerson[] }) {
  return (
    <>
      <div className="bnote">Not ranked yet, closest first. Ranked at <b>{RATE.minDays}</b> active days with a Rating above zero.</div>
      {boardRising(P).map((r) => {
        const d = Math.min(r.R.days, RATE.minDays);
        return (
          <PersonRow r={r} key={r.k}>
            <BoardAvatar r={r} />
            <span className="m"><PersonName r={r} /><span className="bpr"><i style={{ width: d * 10 + '%' }} /></span><small>{d < RATE.minDays ? `${d} of ${RATE.minDays} days` : `Rating ${rFmt(r.R.r)} · needs to pass zero`}</small></span>
          </PersonRow>
        );
      })}
    </>
  );
}

/** The inside of the boards sheet. Only mounted while the sheet is open. */
function BoardsBody() {
  useBus('boards', 'closed', 'callClosed');
  const S = seasonNow(), P = boardPeople(), tab = BOARDS_UI.tab;
  return (
    <>
      <SheetHead title="Boards" sub={`Season ${S.n} · week ${S.week} of 6 · ${S.left} day${S.left > 1 ? 's' : ''} left`} />
      <div className="seg bseg">{TABS.map(([k, l]) => <button key={k} className={k === tab ? 'on' : ''} data-bt={k} onClick={() => openBoards(k)}>{l}</button>)}</div>
      <div className="blist">{tab === 'skill' ? <SkillList P={P} /> : tab === 'season' ? <SeasonList P={P} /> : <RisingList P={P} />}</div>
    </>
  );
}

/**
 * The boards sheet (`#shBoards`), three lists behind one switch.
 * Skill: by Rating, for everyone with ten active days and a Rating above zero, with the best-week card on top and
 * Zuby and two bots as unranked reference rows. Season: by season points. Rising: the unranked, closest first.
 * Tapping an analyst closes the sheet and opens their profile. Open it with `openBoards(tab?)` from core/season.
 * Prototype: `boardsHTML()`, `bAv()`, `openBoards()` in boards.js. Events: boards, closed, callClosed.
 */
export function BoardsSheet() {
  return <Sheet id="shBoards"><BoardsBody /></Sheet>;
}
