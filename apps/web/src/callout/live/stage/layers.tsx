'use client';
/**
 * The Live stage's layers: static markup only, one small component per layer, each rendering exactly the elements
 * the prototype's `build()` created for it. The prototype moved every `id` to a class at build time, so the names
 * (`wBug`, `wCells`, `wClock`, ...) are classes here. Nothing in this file re-renders from the round clock: the
 * `StageRenderer` finds these elements by class and writes their styles, text and inner markup every frame.
 * Elements left empty here are filled by the renderer; do not give them React children.
 */
import { memo } from 'react';
import { MEDIA } from '../../core/assets';
import { LOGO } from '../../core/icons';
import { COL } from '../../core/show';
import type { ShowHost, Trader } from '../../types/show';
import { Icon } from '../../ui/Icon';
import { SEAMS } from '../../seams'; /* the main app's server (seams.ts) */

/** The five-bar voice meter (`VUB`). */
function VuBars() {
  return <div className="wvu"><i /><i /><i /><i /><i /></div>;
}

/**
 * The on-screen chart's canvas: the chart of whoever is on screen, with their entry line. The `StageRenderer` owns
 * the `Chart` drawn on it and sizes it from `layout()`. Prototype: `canvas.whero#wHero` in `build()`, `heroSet`, `heroLevels`.
 */
export const HeroCanvas = memo(function HeroCanvas() {
  return <canvas className="whero wHero" />;
});

/**
 * The full-stage backdrops under everything else: the shade behind the top band, the wipe that crosses on every
 * cut, the scrim behind panels and the studio backdrop of the aftermath. Prototype: `#wShade`, `#wWipe`, `#wScrim`,
 * `#wStudio` in `build()`.
 */
export const StageBackdrops = memo(function StageBackdrops() {
  return (
    <>
      <div className="a wShade" />
      <div className="a wWipe" />
      <div className="a wScrim" />
      <div className="a wStudio" />
    </>
  );
});

/** The camera tape: the strip the seat cells sit on. It is a backdrop too, but sits later in the stacking order. Prototype: `#wTape`. */
export const CameraTape = memo(function CameraTape() {
  return <div className="a wTape" />;
});

/** The on-screen source tag: whose screen is showing, the market, price, change and candle length. Prototype: `#wSrc`. */
export const SourceTag = memo(function SourceTag() {
  return <div className="a wSrc"><div className="k">ON SCREEN</div><div className="w" /><div className="m" /></div>;
});

/**
 * The chart name tag: face, handle and P&L of the trader on screen. On the chart it rides the price as a compact
 * tooltip (`.tip`). Prototype: `#wNp`.
 */
export const NameTag = memo(function NameTag() {
  return <div className="a wNp"><div className="bg" /><div className="ring" /><div className="wvuh" style={{ position: 'absolute' }} /><div className="h" /><div className="ac" /></div>;
});

/** The show bug: logo, show name, bout number, LIVE and the watcher count. Prototype: `#wBug`, `#wWatch`. */
export const ShowBug = memo(function ShowBug() {
  return (
    <div className="a wBug">
      <div className="r1"><div className="mk" dangerouslySetInnerHTML={{ __html: LOGO(64) }} /><div className="wt"><div className="wd" /><div className="ws" /></div></div>
      <div className="r2"><div className="wlive"><i />LIVE</div><div className="wWatch" /></div>
    </div>
  );
});

export interface SeatCellProps {
  /** The seat this cell shows. */
  seat: Trader;
  /** Called with the seat id when the cell is tapped. */
  onPick?: (id: string) => void;
}
/**
 * One seat cell: rank, lead, live or out, camera or initials, handle, P&L and the open position. The renderer moves
 * it along the tape as the ranking changes. Tapping it backs the trader while the pick hint is up.
 * Prototype: the cell template in `buildCells()`.
 */
export const SeatCell = memo(function SeatCell({ seat: t, onPick }: SeatCellProps) {
  return (
    <div className="a wcell tap" data-id={t.id} onClick={() => { if (onPick) onPick(t.id); }}>
      <div className="cam">
        {t.cam ? <img src={MEDIA[t.cam]} alt="" /> : <div className="wfeed" style={{ color: t.col }}>{t.ini}</div>}
        <div className="rk" /><div className="rec"><i />LIVE</div><div className="out">OUT</div>
      </div>
      <div className="nm"><span>@</span>{t.you ? 'YOU' : t.name}</div>
      <div className="pl"><b className="pn" /><span className="wpos" /></div>
      <div className="hit" />
    </div>
  );
});

export interface SeatCellsProps {
  /** Identifies this build of the cells (bout, round and seat ids). A new build remounts every cell, as the prototype rebuilt them. */
  build: string;
  /** The seats on the tape, in seat order. Empty until the stage has painted its first frame. */
  seats: Trader[];
  /** Called with the seat id when a cell is tapped. */
  onPick?: (id: string) => void;
}
/**
 * The seat cells: one per trader on the tape. The stage renderer decides when the set changes (`buildCells`) and the
 * stage re-renders this once with the new seats; everything inside a cell is then painted by the renderer.
 * Prototype: `#wCells` and `buildCells()`.
 */
export function SeatCells({ build, seats, onPick }: SeatCellsProps) {
  return <div className="wCells">{seats.map((t) => <SeatCell key={build + ':' + t.id} seat={t} onPick={onPick} />)}</div>;
}

/** The ON SCREEN frame that travels the tape to whoever is on air. Prototype: `#wAir`. */
export const AirTab = memo(function AirTab() {
  return <div className="a wAir"><div className="tab">ON SCREEN</div></div>;
});

/** The round clock: round label and the LED countdown. Prototype: `#wClock`. */
export const RoundClock = memo(function RoundClock() {
  return <div className="a wClock"><div className="l" /><div className="d" /></div>;
});

/**
 * "In the market": how much money the seats have in the market right now; after the bell, who takes the belt (or
 * your round Edge in a solo session). The prototype built it inside the clock and `layout()` moved it to the end of
 * the stage, where it is its own column of the top band; it is rendered there. Prototype: `#wPot`.
 */
export const MoneyPot = memo(function MoneyPot() {
  return <div className="wPot"><div className="lb" /><div className="v" /></div>;
});

/** The live leaderboard: the room's P&L lines racing during the round, shown once after a lead change. Prototype: `#wRace`, `drawRace()`. */
export const RacePanel = memo(function RacePanel() {
  return (
    <div className="a wpanel wRace">
      <div className="pk">THE LEADERBOARD · LIVE</div><div className="pt" /><div className="ps">P&amp;L THIS ROUND<br />RANKED BY CALLOUT SCORE</div>
      <svg className="wRaceSvg" />
    </div>
  );
});

/** The final standings: the room ranked on Edge when the bell rings, with Zuby's ghost under it. Prototype: `#wStand`, `#wRows`, `drawStand()`. */
export const StandingsPanel = memo(function StandingsPanel() {
  return (
    <div className="a wpanel wStand">
      <div className="pk">THE LEADERBOARD · FINAL</div><div className="pt" /><div className="ps">EDGE = RESULT FOR THE RISK TAKEN<br />−100 TO +100 · RANKS THE BOUT</div>
      <div className="wRows" />
    </div>
  );
});

export interface LeaderSpotlightProps {
  /** Called when the Copy lower third is tapped. */
  onCopy?: () => void;
}
/**
 * The leader spotlight (the new leader's camera) and the Copy lower third that opens their trade in your ticket.
 * Prototype: `#wSpot`, `#wCta`, `copyLeader()`.
 */
export const LeaderSpotlight = memo(function LeaderSpotlight({ onCopy }: LeaderSpotlightProps) {
  return (
    <>
      <div className="a wSpot"><div className="cam" /><div className="np2"><div className="k">LEADER</div><div className="t" /></div></div>
      <div className="a tap wCta" role="button" aria-label="Copy the leader" onClick={onCopy}><div className="av" /><div className="m"><div className="a1" /><div className="a2" /></div><div className="btn">Copy</div></div>
    </>
  );
});

/** The alert banner: lead changes, big moves, guardrail warnings. One at a time. Prototype: `#wAlert`. */
export const AlertBanner = memo(function AlertBanner() {
  return <div className="a wAlert"><div className="tg" /><div className="tx" /></div>;
});

/** The countdown: 3 · 2 · 1 · TRADE into a round. Prototype: `#wCd`. */
export const Countdown = memo(function Countdown() {
  return <div className="a wCd" />;
});

/** The winner card: who won the round, on what Edge, P&L and drawdown. Prototype: `#wWin`. */
export const WinnerCard = memo(function WinnerCard() {
  return <div className="a wWin"><div className="wr" /><div className="k" /><div className="nm" /><div className="st" /><div className="pill"><span /></div></div>;
});

export interface WinnersChairProps {
  /** The show's host, for the host tile. */
  host: ShowHost;
}
/**
 * The winner's chair: the "After the bell" bump, then host and guest tiles, the result lower third and the host's
 * question. Prototype: `#wBump`, `#wIv` (`#wTH`, `#wTG`, `#wIvL3`, `#wIvRes`, `#wIvWho`, `#wIvSt`, `#wAsk`), `renderAfter()`.
 */
export const WinnersChair = memo(function WinnersChair({ host }: WinnersChairProps) {
  return (
    <>
      <div className="a wBump"><div className="k" /><div className="t">After the bell</div><div className="u" /></div>
      <div className="a wIv">
        <div className="kick" /><div className="ttl" />
        <div className="wtile wTH">
          <div className="off"><div className="c" style={{ borderColor: COL.violet, color: COL.violet }}>{host.ini}</div><div className="m">HOST CAMERA</div></div>
          <div className="nmp"><div className="k" style={{ background: COL.violet }}>HOST</div><div className="t">{host.h}</div></div>
          <VuBars />
        </div>
        <div className="wtile wTG">
          <div className="in" style={{ position: 'absolute', inset: 0 }} />
          <div className="nmp"><div className="k" /><div className="t" /></div>
          <VuBars />
        </div>
        <div className="wIvL3"><div className="wIvRes" /><div className="wIvWho"><div className="n" /><div className="l" /></div><div className="wIvSt" /></div>
        <div className="wAsk"><div className="k">THE HOST ASKS</div><div className="q" /></div>
      </div>
    </>
  );
});

/** Up next: who plays the next round or bout. Prototype: `#wNext`. */
export const UpNext = memo(function UpNext() {
  return <div className="a wNext"><div className="k">UP NEXT · AFTER THE BREAK</div><div className="t" /><div className="row" /><div className="f" /></div>;
});

export interface RulesBarProps {
  /** Round length as printed: `2-MIN`, `45-SEC` (`show.RMIN`). */
  rmin: string;
}
/** The rules bar along the bottom of the broadcast layout. Prototype: `#wBar`. */
export const RulesBar = memo(function RulesBar({ rmin }: RulesBarProps) {
  return (
    <div className="a wBar">
      <div className="rules">
        <span>RULES</span>
        {rmin + ' ROUNDS / 50× MAX / RANKED ON RISK'}
      </div>
      <div className="rt">
        <div className="s">{SEAMS.market ? 'PAPER · LIVE PRICES' : 'PAPER · SIMULATED PRICES'}</div>
        <div className="b" />
      </div>
    </div>
  );
});

export interface ExitFullScreenProps {
  /** Called when the button is tapped. */
  onExit?: () => void;
}
/**
 * The exit button of 16:9 full screen. Hidden until the renderer's `layout()` shows it; it fades (`.idle`) after
 * three seconds without the pointer moving. Prototype: `#wExit`.
 */
export const ExitFullScreen = memo(function ExitFullScreen({ onExit }: ExitFullScreenProps) {
  return <button className="wexit wExit" aria-label="Exit full screen" hidden onClick={onExit}><Icon name="x" size={16} /></button>;
});
