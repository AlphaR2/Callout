'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBus, useRaf, useUI } from '../react/hooks';
import type { Show, Trader } from '../types/show';
import { PickHint } from './StageControls';
import { collectStage, StageRenderer } from './stage/StageRenderer';
import {
  AirTab, AlertBanner, CameraTape, Countdown, ExitFullScreen, HeroCanvas, LeaderSpotlight, MoneyPot, NameTag, RacePanel, RoundClock, RulesBar,
  SeatCells, ShowBug, SourceTag, StageBackdrops, StandingsPanel, UpNext, WinnerCard, WinnersChair,
} from './stage/layers';

export interface LiveStageProps {
  /** The show to put on this stage (one of `WATCH.shows`). */
  show: Show;
}
/**
 * The broadcast stage of one show (`.wbox`): the on-screen chart's canvas and the scaled stage (`.wst`) with every
 * layer in the prototype's order. The layers are static markup; on mount their elements are collected by class into
 * the renderer's `W` map and a `StageRenderer` paints them every animation frame from the show's round clock, while
 * the Live view is showing (or the show is full screen). The renderer is destroyed on unmount.
 * The only thing that re-renders here is the set of seat cells, when the renderer says the seats changed.
 * Prototype: `build()` and the `render()` loop in watch.js. Events: ui, live.
 */
export function LiveStage({ show }: LiveStageProps) {
  const box = useRef<HTMLDivElement>(null);
  const R = useRef<StageRenderer | null>(null);
  const [cells, setCells] = useState<{ build: string; seats: Trader[] }>({ build: '', seats: [] });
  const ui = useUI();
  useBus('live');
  useEffect(() => {
    const b = box.current, W = b ? collectStage(b) : null;
    if (!b || !W) return;
    const r = new StageRenderer(b, W, show, { onCells: (build, seats) => setCells({ build, seats }) });
    R.current = r;
    return () => { R.current = null; r.destroy(); };
  }, [show]);
  /* the cells for this build are in the DOM now: hand their elements to the renderer */
  useLayoutEffect(() => { if (R.current) R.current.bindCells(cells.build); }, [cells]);
  useRaf(() => { if (R.current) R.current.render(); }, ui.view === 'live' || show.full);
  const exit = useCallback(() => show.setFull(false), [show]);
  return (
    <div className="wbox" ref={box}>
      <HeroCanvas />
      <div className="wst P">
        <StageBackdrops />
        <SourceTag />
        <NameTag />
        <ShowBug />
        <CameraTape />
        <SeatCells build={cells.build} seats={cells.seats} onPick={show.back} />
        <AirTab />
        <RoundClock />
        <RacePanel />
        <StandingsPanel />
        <LeaderSpotlight onCopy={show.copyLeader} />
        <AlertBanner />
        <Countdown />
        <WinnerCard />
        <WinnersChair host={show.cfg.host} />
        <UpNext />
        <RulesBar rmin={show.RMIN} />
        <MoneyPot />
      </div>
      <ExitFullScreen onExit={exit} />
      <PickHint show={show} />
    </div>
  );
}
