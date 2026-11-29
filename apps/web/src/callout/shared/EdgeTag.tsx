'use client';
import type { MouseEvent } from 'react';
import { openPool } from '../core/coins';
import { callEdge, edgeCls, edgeFmt } from '../core/edge';
import { useBus } from '../react/hooks';
import type { Call } from '../types/core';

export interface EdgeTagProps {
  /** The call whose Edge is shown. With no call the tag renders empty (the stylesheet hides an empty reel chip). */
  call: Call | null | undefined;
  /** Show only the number (`+12`) instead of `Edge +12`. */
  short?: boolean;
  /** DOM id: `mEg` on the phone's call strip, `tmEg` on the wide read. */
  id?: string;
  /** Base class names. Default `egv`. The phone strip passes `egv egm`, the reel passes `chip egc`. */
  className?: string;
}

/**
 * The live Edge of a call, as a small tag: `Edge +12`, green above zero and red below. Tap it to open the call's
 * back / fade pool. It sits on the phone's call strip (`#mEg`), on the wide read (`#tmEg`) and as a chip on each
 * reel slide (`.chip.egc`). The tap does not reach the element it sits in.
 * Prototype: `edgeChip(el, call, short)` in edge.js and the document click listener at the end of coins.js.
 * Events: tick, callClosed.
 */
export function EdgeTag({ call, short = false, id, className = 'egv' }: EdgeTagProps) {
  useBus('tick', 'callClosed');
  if (!call || !call.pair || !call.side) return <span id={id} className={className} />;
  const v = callEdge(call), k = edgeCls(v);
  const tap = (e: MouseEvent): void => { e.stopPropagation(); e.preventDefault(); openPool(call); };
  return <span id={id} className={className + (k ? ' ' + k : '')} onClick={tap}>{short ? edgeFmt(v) : `Edge ${edgeFmt(v)}`}</span>;
}
