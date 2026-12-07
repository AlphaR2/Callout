'use client';
import { BOUT } from '../core/bouts';
import { EDGE, callEdge, edgeAt, edgeCls, edgeFmt, edgeOdds, edgeTag, edgeUsed } from '../core/edge';
import { TK } from '../core/ticket';
import { SEAMS } from '../seams';
import { useBus } from '../react/hooks';
import type { Position } from '../types/core';
import type { EdgeCall, EdgeSkip, PositionEdge } from '../types/edge';

/** Why a position is not scored, as shown in its Edge row. */
const SKIP_TXT: Record<EdgeSkip, string> = {
  copy: 'A copy earns no Edge. Only your own calls are scored.',
  open: 'Not scored. It had no stop and take when you opened it.',
  call: 'Scored as your call.',
};

/** An Edge value in bold, green or red. Prototype: `edgeVal(v)`. */
function EdgeVal({ v }: { v: number }) {
  return <b className={edgeCls(v)}>{edgeFmt(v)}</b>;
}

/** The inline ` · Edge +12` used in list rows. */
function InlineEdge({ v }: { v: number }) {
  return <>{' · '}<span className={'egv ' + edgeCls(v)}>Edge {edgeFmt(v)}</span></>;
}

export interface PositionEdgeRowProps {
  /** The open position. It is tagged for Edge on first render if it was not yet (`edgeTag`). */
  pos: Position;
}

/**
 * One line inside an open position on You: its live Edge with what the take and the stop would score, or the
 * reason it is not scored (a copy, no stop and take, or scored as your call). Renders nothing for a bout position.
 * Prototype: `edgePosHTML(p)` and `edgePosPaint(n, p)` in edge.js. Events: tick, pos.
 */
export function PositionEdgeRow({ pos }: PositionEdgeRowProps) {
  useBus('tick', 'pos');
  const g = edgeTag(pos);
  if (!g) return null;
  if (g.skip) return <div className="egr off"><span>Edge</span><small>{SKIP_TXT[g.skip]}</small></div>;
  const o = edgeOdds(g.L), v = edgeAt(g.L, pos.pair.price);
  return <div className="egr"><span>Edge</span><b className={'egn ' + edgeCls(v)}>{edgeFmt(v)}</b><small>take {edgeFmt(o.win)} · stop {edgeFmt(o.lose)}{g.scored ? '' : ' · practice'}</small></div>;
}

export interface HistoryEdgeProps {
  /** The closed trade (or anything that carries its `eg`). */
  trade: { eg?: PositionEdge | null };
}

/**
 * The Edge a closed trade settled at, inline in its history row: ` · Edge +32`. Nothing when the trade was not scored.
 * Prototype: `edgeHistHTML(h)` in edge.js. Events: none (the row re-renders with its list).
 */
export function HistoryEdge({ trade }: HistoryEdgeProps) {
  const g = trade.eg;
  return g && g.edge != null ? <InlineEdge v={g.edge} /> : null;
}

export interface CallEdgeProps {
  /** The call: live Edge while it is open, final Edge once it has settled. */
  call: EdgeCall;
}

/**
 * The Edge of a call, inline in a call row (your calls on You, an analyst's calls on their profile): ` · Edge +12`.
 * Prototype: `edgeCallHTML(c)` in edge.js. Events: none (the row re-renders with its list).
 */
export function CallEdge({ call }: CallEdgeProps) {
  return <InlineEdge v={callEdge(call)} />;
}

export interface BoutEdgeProps {
  /** The bout record. `edge` is null or absent when no round counted. */
  bout: { edge?: number | null };
}

/**
 * The Edge of a finished bout, inline in its row on the Bouts tab: ` · Edge +18`. Nothing when no round counted.
 * Prototype: `edgeBoutHTML(b)` in edge.js. Events: none (the row re-renders with its list).
 */
export function BoutEdge({ bout }: BoutEdgeProps) {
  return bout.edge != null ? <InlineEdge v={bout.edge} /> : null;
}

/**
 * The Edge line on the order ticket: what this trade can win or lose in Edge and which of today's three it is,
 * or why it will not be scored (a bout, a copy, no stop and take). It renders the inside of `#tkEg`; the ticket
 * renders `<div className="tk-eg" id="tkEg"><TicketEdgeLine /></div>`. Nothing off the order step.
 * Prototype: `edgeTkHTML()` in edge.js. Events: ticket, pos, bout.
 */
export function TicketEdgeLine() {
  useBus('ticket', 'pos', 'bout');
  const t = TK;
  if (!t || t.step !== 'order') return null;
  const lab = <span className="egl">Edge</span>;
  if (t.bout || BOUT.on) return <>{lab}<small>Scored at the bell, on your result for the size and time held.</small></>;
  if (t.pair?.scores === false) return <>{lab}<small>{t.pair.open === false ? 'Closing only: this market takes no new orders.' : SEAMS.calls?.canPost() ? 'A practice market: your call posts, but earns no Edge.' : 'A practice market: no Edge.'}</small></>;
  if (t.call && t.call.a !== 'you') return <>{lab}<small>A copy earns no Edge. Only your own calls are scored.</small></>;
  if (!(t.slOn && t.tpOn)) return <>{lab}<small>Set a stop and a take to score this trade.</small></>;
  const s = 100 * t.slP / (t.slP + t.tpP), n = edgeUsed('call');
  return <>{lab}<small><EdgeVal v={Math.round(100 - s)} /> take · <EdgeVal v={-Math.round(s)} /> stop</small><em>{n >= EDGE.cap ? 'Practice' : `${n + 1} of ${EDGE.cap} today`}</em></>;
}
