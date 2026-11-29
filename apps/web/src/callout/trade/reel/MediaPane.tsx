'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WIDE } from '../../core/ui';
import { useUI } from '../../react/hooks';
import { Reel } from './Reel';

/** What is left of the old browse screen inside the pane: its empty top bar, stage, rows and "more" grid. All hidden in V10. */
function PaneShell() {
  return (
    <>
      <div className="fd-top" id="fdTop" />
      <div className="mstage" id="mStage" />
      <div id="mRows" />
      <div className="mmore"><div className="h-sec" id="mMoreH" /><div className="mgrid" id="mGrid" /></div>
    </>
  );
}

/**
 * Where the reel lives. On the phone the reel (`#reel`) is a child of the calls view and covers it, and the media
 * pane (`#tMedia`) sits next to it, hidden. On wide layouts the pane moves into the Trade view, in front of the
 * chart block, and holds the reel there, so the reel takes the chart's place and the Trade side panel stays.
 *
 * Render it once, inside `#vCalls` (`<CallsView>` does). On wide layouts it finds `#vTrade`, adds
 * `<div class="t-media" id="tMedia">` before `.t-chart` (or uses a `#tMedia` that is already a child of `#vTrade`)
 * and renders into it. If there is no Trade view on the page, the pane stays inside `#vCalls` with the reel in it.
 *
 * Prototype: the `pane` element and `dock()` in media.js, plus the part of `sync()` that moves the reel. The pane's
 * own content (filter bar, stage, rows, tiles: `paintMedia`, `filters`, `tile`) is never painted in V10, so only
 * its empty skeleton is kept. Bus events: `ui`.
 */
export function MediaPane() {
  useUI();
  const wide = WIDE();
  /* undefined: not looked yet. null: no Trade view to move into. An element: the pane inside the Trade view. */
  const [slot, setSlot] = useState<HTMLElement | null | undefined>(undefined);
  /** the pane element this component added to the Trade view, so it can take it away again */
  const made = useRef<HTMLElement | null>(null);
  /* dock(): on wide layouts make sure the pane is in the Trade view, in front of the chart block */
  useLayoutEffect(() => {
    if (!wide || (slot && slot.isConnected)) return;
    const vt = document.getElementById('vTrade');
    if (!vt) { if (slot !== null) setSlot(null); return; }
    const kids = Array.from(vt.children) as HTMLElement[];
    let el = kids.find((c) => c.id === 'tMedia');
    if (!el) {
      el = document.createElement('div');
      el.className = 't-media';
      el.id = 'tMedia';
      vt.insertBefore(el, kids.find((c) => c.classList.contains('t-chart')) || null);
      made.current = el;
    }
    setSlot(el);
  });
  /* back on the phone, or gone: take the pane out of the Trade view */
  useLayoutEffect(() => {
    if (!wide) return;
    return () => {
      if (made.current) { made.current.remove(); made.current = null; }
      setSlot(undefined);
    };
  }, [wide]);

  if (!wide) return <><Reel /><div className="t-media" id="tMedia"><PaneShell /></div></>;
  if (slot === undefined) return null;
  if (slot === null) return <div className="t-media" id="tMedia"><PaneShell /><Reel /></div>;
  return createPortal(<><PaneShell /><Reel /></>, slot);
}
