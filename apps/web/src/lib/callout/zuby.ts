// Seam 7 of the Callout integration: Zuby from our server (apps/server/src/modules/zuby). This answers his Zuby seam
// (`SEAMS.zuby`) and fills his `KR`:
// - asking: the server answers with his brain's words; each step it names is shown through his own step callback and
//   makes its move on screen with his own functions (a chart, a ticket to review, a close, a call, a screen); nothing
//   trades until you tap;
// - the record and the latest grades are the server's: a newly graded forecast fires his `krGraded`, so his thread says
//   it when it is about a market you are looking at or hold;
// - fades are decided on the server; a newly decided duel posts his note (`duelEnd`) with the server's head-to-head;
// - Zuby's Rating (the Skill board's reference row) is the server's.
// Validated with the contract's schemas before anything reaches his objects.
import { zubyReply, zubyState, type ZubyMove, type ZubyState } from '@earnduel/contract';
import { emit, on } from '@/callout/core/bus';
import { openBouts } from '@/callout/core/bouts';
import { KR } from '@/callout/core/forecast';
import { pairOf } from '@/callout/core/market';
import { closePos, duelEnd } from '@/callout/core/positions';
import { ST } from '@/callout/core/state';
import { openTicket } from '@/callout/core/ticket';
import { playCall, setTrade } from '@/callout/core/trade';
import { WATCH } from '@/callout/core/show';
import { UI, go, toast } from '@/callout/core/ui';
import { SEAMS, type ZubySeam } from '@/callout/seams';
import type { BrainReply, BrainStep, Position } from '@/callout/types/core';
import type { Rating } from '@/callout/types/edge';
import type { ForecastGrade } from '@/callout/types/market';
import { callBySid } from './calls';

/** how often the record, the grades and your head-to-head are read again */
const POLL_MS = 30_000;
/** after a trade closes, the server has decided its duel by then */
const AFTER_CLOSE_MS = 1_500;
/** what Zuby says when the server cannot answer (his voice; nothing made up) */
const NO_ANSWER = 'I cannot reach the server right now. Ask me again in a moment.';

/**
 * Your open trades sent as fades that the server did not make duels (they went Zuby's way, or it had no read), by the
 * server's trade id. They show as plain trades, as his ticket does when you pick the side yourself: no "Fading Zuby", no
 * duel. The account adapter reads it as it fills his positions.
 */
export const plainFades = new Set<string>();

export interface ZubyDeps {
  api: string;
  fetch?: typeof fetch;
}

export function connectZuby(d: ZubyDeps) {
  const api = d.api.replace(/\/$/, '');
  const doFetch = d.fetch ?? fetch.bind(globalThis);
  let state: ZubyState | null = null;
  let stopped = false;
  /* what was already seen, so only what is new is announced (nothing on the first read) */
  let seenGrade = -1;
  const seenDuels = new Set<string>();
  let first = true;

  /** a move the server named, made with his own functions */
  function make(m: ZubyMove | null): (() => void) | undefined {
    if (!m) return undefined;
    switch (m.k) {
      case 'chart':
        return () => {
          const P = pairOf(m.sym);
          if (!P) return;
          setTrade(P, m.tf);
          go('trade');
        };
      case 'ticket':
        return () => {
          const P = pairOf(m.sym);
          if (!P) return;
          setTrade(P, ST.tf);
          go('trade');
          openTicket({ pair: P, side: m.side, usd: m.usd });
        };
      case 'close':
        return () => {
          /* the server's trade id is his position's id with a letter in front (lib/callout/account.ts) */
          const pos = ST.positions.find((p) => 't' + p.id === m.trade);
          if (!pos) return toast('That trade is already closed');
          closePos(pos, 'manual');
          toast('Closed');
        };
      case 'play':
        return () => playCall(callBySid(m.call));
      case 'you':
        return () => go('you');
      case 'live':
        return () => go('live');
      case 'bouts':
        return () => openBouts();
    }
  }

  /** the coin a question is about: the show's on Live (asked from beside its chat), else the one on Trade */
  function askedAbout(): string {
    const sh = UI.view === 'live' ? WATCH.cur() : null;
    const s = sh ? sh.cfg.market || sh.cfg.gp : null;
    return s && pairOf(s) ? s : ST.pair.s;
  }

  async function ask(q: string, step: BrainStep): Promise<BrainReply> {
    let r: Response;
    try {
      r = await doFetch(`${api}/v1/zuby/ask`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ q, sym: askedAbout(), tf: ST.tf }),
      });
    } catch {
      return { say: NO_ANSWER };
    }
    if (!r.ok) return { say: NO_ANSWER };
    const R = zubyReply.safeParse(await r.json().catch(() => null));
    if (!R.success) return { say: NO_ANSWER };
    for (const s of R.data.steps) await step(s.label, make(s.move));
    const actions = R.data.actions.map((a) => {
      const fn = make(a.move);
      return { label: a.label, ...(a.primary ? { primary: true } : {}), ...(fn ? { fn } : {}) };
    });
    return { say: R.data.say, ...(actions.length ? { actions } : {}) };
  }

  /** the server's state into his `KR`; what is new since the last read is announced his way */
  function apply(s: ZubyState) {
    state = s;
    const grades: ForecastGrade[] = [];
    for (const g of s.grades) {
      const pair = pairOf(g.sym);
      if (pair) grades.push({ pair, tf: g.tf, pred: g.pred, act: g.act, hit: g.hit, at: g.at });
    }
    KR.hist.splice(0, KR.hist.length, ...grades);
    if (s.you) {
      KR.you.w = s.you.w;
      KR.you.l = s.you.l;
      KR.streak = s.you.streak;
      plainFades.clear();
      for (const id of s.you.plain) plainFades.add(id);
      let changed = false;
      for (const p of ST.positions)
        if (plainFades.has('t' + p.id) && (p.kr || p.tag === 'fade')) {
          p.kr = null;
          p.tag = null;
          p.from = null;
          changed = true;
        }
      if (changed) emit('pos');
    }
    const newest = grades[0]?.at ?? seenGrade;
    if (!first)
      for (const g of grades
        .filter((x) => x.at > seenGrade)
        .slice()
        .reverse())
        emit('krGraded', g);
    seenGrade = Math.max(seenGrade, newest);
    for (const x of s.you?.duels ?? []) {
      if (seenDuels.has(x.trade)) continue;
      seenDuels.add(x.trade);
      if (first) continue;
      const pair = pairOf(x.sym);
      if (!pair) continue;
      /* his note, with the server's head-to-head (already in KR); the position, if it is still open, is marked decided */
      const pos = ST.positions.find((p) => 't' + p.id === x.trade);
      duelEnd(pos ?? ({ pair, kr: null } as unknown as Position), x.pnl);
    }
    first = false;
    emit('agent');
  }

  async function refresh() {
    if (stopped) return;
    try {
      const r = await doFetch(`${api}/v1/zuby`, { credentials: 'include' });
      if (!r.ok) return;
      const s = zubyState.safeParse(await r.json());
      if (s.success) apply(s.data);
    } catch {
      /* the next read tries again */
    }
  }

  const seam: ZubySeam = {
    ask,
    record: () => state?.record ?? { n: 0, hits: 0, pct: 0 },
    rating: () => (state?.rating as Rating | undefined) ?? null,
  };
  SEAMS.zuby = seam;

  const ready = refresh();
  const t = setInterval(() => void refresh(), POLL_MS);
  const off = on('closed', () => void setTimeout(() => void refresh(), AFTER_CLOSE_MS));

  return {
    ready,
    refresh,
    stop() {
      stopped = true;
      clearInterval(t);
      off();
      if (SEAMS.zuby === seam) SEAMS.zuby = null;
    },
  };
}
